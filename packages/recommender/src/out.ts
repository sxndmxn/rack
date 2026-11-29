// The CLI's output: answers and reports go to stdout, progress and problems go to stderr.

function print(text = ""): void {
  process.stdout.write(`${text}\n`)
}

function printError(text: string): void {
  process.stderr.write(`${text}\n`)
}

export { print, printError }
