/** A reply to an offer has no message id, so it travels as a first line "> name: snippet". */
export function splitQuote(body: string): { quote: { name: string; text: string } | null; text: string } {
  if (!body.startsWith("> ")) return { quote: null, text: body };
  const nl = body.indexOf("\n");
  const first = nl === -1 ? body.slice(2) : body.slice(2, nl);
  const rest = nl === -1 ? "" : body.slice(nl + 1);
  const colon = first.indexOf(": ");
  return {
    quote: colon === -1 ? { name: "", text: first } : { name: first.slice(0, colon), text: first.slice(colon + 2) },
    text: rest,
  };
}

export function makeQuote(name: string, text: string) {
  const snippet = text.replace(/\s+/g, " ").slice(0, 80);
  return `> ${name}: ${snippet}`;
}
