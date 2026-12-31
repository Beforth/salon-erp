// Services are added by typing their codes: "5" or "1 2 1 3".
export const isCodeEntry = (text) => /^\s*\d+(\s+\d+)*\s*$/.test(text || '')

/** The services for the codes typed, in order and repeats included, and the codes that match nothing. */
export function servicesForCodes(text, services) {
  const found = []
  const unknown = []
  for (const part of String(text).trim().split(/\s+/).filter(Boolean)) {
    const service = services.find((s) => s.code === Number(part))
    if (service) found.push(service)
    else unknown.push(part)
  }
  return { found, unknown }
}
