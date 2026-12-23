// Stands in for api.anthropic.com in the browser tests, so they cost nothing
// and always get the same answer. The business in the request picks the case.
import { createServer } from "node:http";

type Request = { model: string; messages: { content: string }[] };

createServer(async (request, response) => {
  const send = (status: number, body: unknown) =>
    response.writeHead(status, { "content-type": "application/json", "request-id": "req_test" }).end(JSON.stringify(body));
  if (request.method === "GET") return send(200, { ready: true });

  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const { model, messages } = JSON.parse(Buffer.concat(chunks).toString()) as Request;
  const facts = JSON.parse(messages[0].content) as { view: string; totals: { CPA: string }; campaigns: { name: string }[] };

  if (request.headers.authorization !== "Bearer test-key" || facts.view.includes("Harbor Coffee")) {
    return send(401, { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } });
  }
  await new Promise((resolve) => setTimeout(resolve, 400)); // long enough to see the waiting state

  const cpa = facts.view.includes("Kite Mobile") ? "€98765.43" : facts.totals.CPA.split(",")[0];
  const text = JSON.stringify({
    headline: `Each conversion now costs ${cpa}`,
    text: `The full figure is ${facts.totals.CPA}. Most of the spend went to ${facts.campaigns[0].name}.`,
    checks: ["See whether the audience of the largest campaign has seen its ads too often."],
  });
  send(200, {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model,
    content: [{ type: "text", text }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  });
}).listen(Number(process.argv[2]));
