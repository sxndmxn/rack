import { randomUUID } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"

const load = <T>(file: string): T | null => (existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : null)

// Readers see either the previous file or the complete replacement.
function save(file: string, value: unknown) {
  mkdirSync(dirname(file), { recursive: true })
  const previous = statSync(file, { throwIfNoEntry: false })
  const destination = previous ? realpathSync(file) : file
  const temporary = `${destination}.${randomUUID()}.tmp`
  try {
    const mode = previous?.mode ?? 0o666
    writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { flag: "wx", mode })
    renameSync(temporary, destination)
  } finally {
    rmSync(temporary, { force: true })
  }
}

export { load, save }
