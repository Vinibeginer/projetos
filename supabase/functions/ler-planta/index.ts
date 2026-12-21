// ler-planta DESLIGADA: o dono do projeto não autorizou custos com a API.
// Esta versão (a publicada no Supabase) não lê nenhuma chave e não chama nenhum serviço pago;
// só responde que a leitura por IA está desativada. prompt.ts e leitura-schema.json continuam
// como referência do formato leitura-planta/1 (usado na importação e nos testes).
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  return new Response(
    JSON.stringify({ erro: "desativada", mensagem: "A leitura automática por IA está desativada (sem custos). Use Importar .json ou desenhe sobre a imagem." }),
    { status: 503, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" } },
  );
});
