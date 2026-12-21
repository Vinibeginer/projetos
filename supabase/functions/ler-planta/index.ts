// ═══════════════════════════════════════════════════════════════
//  ler-planta — lê a planta (ou croqui cotado) de UM pavimento com o Claude
//
//  Entrada (POST JSON, com o login do site no cabeçalho Authorization):
//    { pavimento, arquivo: { tipo: 'imagem'|'pdf', media_type, dados (base64), largura?, altura? },
//      dicas: { unidade?, espessura?, observacoes?, referencia? }, qualidade: 'normal'|'caprichada' }
//  Saída: text/event-stream com
//    data: {"t": "<trecho>"}                        → progresso (texto do JSON sendo escrito)
//    data: {"fim": true, "texto": "<JSON>", ...}    → leitura completa (leitura-schema.json)
//    data: {"erro": "<código>", "mensagem": "…"}    → falha
//
//  • Só dono e editores da obra usam (cada leitura tem custo na conta da API).
//  • A chave da API fica no segredo ANTHROPIC_API_KEY do projeto Supabase, nunca no site.
//  • Plano gratuito do Supabase: cada chamada tem até 150 s; por isso a página lê um pavimento por chamada.
// ═══════════════════════════════════════════════════════════════
import Anthropic from "npm:@anthropic-ai/sdk@1.15.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import schema from "./leitura-schema.json" with { type: "json" };
import { type Dicas, pedidoDoPavimento, SISTEMA } from "./prompt.ts";

const MODELO = "claude-opus-5-5";
const MAX_BASE64 = 7_000_000; // ~5 MB de arquivo
const TIPOS_IMAGEM = ["image/png", "image/jpeg", "image/webp", "image/gif"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" } });

type Arquivo = { tipo?: string; media_type?: string; dados?: string; largura?: number; altura?: number };
type Pedido = { pavimento?: string; arquivo?: Arquivo; dicas?: Dicas; qualidade?: string };

/** Dono ou editor da obra do projeto (mesma regra do site: acesso_projeto). */
async function papelNaObra(authorization: string): Promise<string | null> {
  const supa = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supa.rpc("acesso_projeto");
  if (error) throw new Error("acesso: " + error.message);
  const linha = Array.isArray(data) ? data[0] : data;
  return linha && typeof linha.papel === "string" ? linha.papel : null;
}

function conteudo(arq: Arquivo) {
  if (arq.tipo === "pdf") {
    return { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data: arq.dados! } };
  }
  return {
    type: "image" as const,
    source: { type: "base64" as const, media_type: arq.media_type as "image/png" | "image/jpeg" | "image/webp" | "image/gif", data: arq.dados! },
  };
}

/** Texto final da resposta: os blocos de texto depois do último bloco de fallback (se um modelo recusou no meio). */
function textoFinal(content: Array<{ type: string; text?: string }>): string {
  let inicio = 0;
  content.forEach((b, i) => {
    if (b.type === "fallback") inicio = i + 1;
  });
  return content.slice(inicio).filter((b) => b.type === "text").map((b) => b.text || "").join("");
}

function mensagemDeErro(e: unknown): { erro: string; mensagem: string } {
  if (e instanceof Anthropic.AuthenticationError) return { erro: "chave_invalida", mensagem: "A chave da API do Claude foi recusada. Confira o segredo ANTHROPIC_API_KEY no Supabase." };
  if (e instanceof Anthropic.PermissionDeniedError) return { erro: "sem_permissao", mensagem: "A conta da API não tem acesso a este modelo." };
  if (e instanceof Anthropic.RateLimitError) return { erro: "limite", mensagem: "Limite de uso da API atingido. Tente de novo em alguns minutos." };
  if (e instanceof Anthropic.BadRequestError) return { erro: "pedido_invalido", mensagem: "A API recusou o pedido: " + e.message };
  if (e instanceof Anthropic.APIUserAbortError) return { erro: "cancelado", mensagem: "Leitura cancelada." };
  if (e instanceof Anthropic.APIConnectionError) return { erro: "conexao", mensagem: "Sem conexão com a API do Claude." };
  if (e instanceof Anthropic.APIError) return { erro: "api", mensagem: `Erro da API (${e.status}): ${e.message}` };
  return { erro: "interno", mensagem: e instanceof Error ? e.message : String(e) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json(405, { erro: "metodo", mensagem: "Use POST." });

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return json(401, { erro: "login", mensagem: "Entre no site para usar a leitura." });
  let papel: string | null;
  try {
    papel = await papelNaObra(authorization);
  } catch (e) {
    return json(500, { erro: "acesso", mensagem: e instanceof Error ? e.message : String(e) });
  }
  if (papel !== "dono" && papel !== "editor") return json(403, { erro: "papel", mensagem: "Só o dono e os editores da obra podem ler plantas com IA." });

  const chave = Deno.env.get("ANTHROPIC_API_KEY");
  if (!chave) return json(503, { erro: "chave_ausente", mensagem: "A leitura por IA ainda não foi ativada: falta o segredo ANTHROPIC_API_KEY nas Edge Functions do Supabase." });

  let pedido: Pedido;
  try {
    pedido = await req.json();
  } catch {
    return json(400, { erro: "json", mensagem: "Corpo inválido." });
  }
  const arq = pedido.arquivo || {};
  const ehPdf = arq.tipo === "pdf";
  if (!arq.dados || typeof arq.dados !== "string" || (!ehPdf && !TIPOS_IMAGEM.includes(arq.media_type || ""))) {
    return json(400, { erro: "arquivo", mensagem: "Envie uma imagem (PNG, JPG, WEBP) ou um PDF." });
  }
  if (arq.dados.length > MAX_BASE64) return json(413, { erro: "grande", mensagem: "Arquivo grande demais (máx. ~5 MB)." });

  const client = new Anthropic({ apiKey: chave });
  const effort = pedido.qualidade === "caprichada" ? "high" : "medium";
  const texto = pedidoDoPavimento(pedido.pavimento || "", ehPdf ? null : arq.largura ?? null, ehPdf ? null : arq.altura ?? null, pedido.dicas || {});
  const enc = new TextEncoder();

  const corpo = new ReadableStream({
    async start(controller) {
      let aberto = true;
      const envia = (obj: unknown) => {
        if (aberto) controller.enqueue(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));
      };
      // a leitura começa pensando (sem texto): o ping mantém a conexão viva
      const ping = setInterval(() => aberto && controller.enqueue(enc.encode(": ping\n\n")), 10_000);
      const stream = client.beta.messages.stream({
        model: MODELO,
        max_tokens: 64000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort, format: { type: "json_schema", schema } },
        system: SISTEMA,
        messages: [{ role: "user", content: [conteudo(arq), { type: "text", text: texto }] }],
      });
      req.signal.addEventListener("abort", () => stream.abort());
      stream.on("text", (delta) => envia({ t: delta }));
      try {
        const msg = await stream.finalMessage();
        if (msg.stop_reason === "refusal") envia({ erro: "recusa", mensagem: "O modelo recusou a leitura deste arquivo." });
        else if (msg.stop_reason === "max_tokens") envia({ erro: "incompleto", mensagem: "A leitura ficou grande demais e foi cortada. Tente um pavimento por imagem, com recorte só da planta." });
        else envia({ fim: true, texto: textoFinal(msg.content as Array<{ type: string; text?: string }>), modelo: msg.model, uso: msg.usage });
      } catch (e) {
        envia(mensagemDeErro(e));
      } finally {
        clearInterval(ping);
        aberto = false;
        controller.close();
      }
    },
  });
  return new Response(corpo, { headers: { ...CORS, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" } });
});
