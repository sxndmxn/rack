import { expect, test } from "bun:test"
import { postIds, tableRows, toIsbn10 } from "../apps/shelf/scripts/lookup.ts"

test("the first heading can contain a Windows Markdown table", () => {
  const note = "## Posts\r\n| A | B |\r\n| --- | :---: |\r\n| one | two |\r\n## Next\r\n| other |"
  expect(() => tableRows(note, "Posts")).not.toThrow()
  expect(tableRows(note, "Posts")).toEqual([["one", "two"]])
})

test("an empty post cell has no post number", () => expect(postIds(" ")).toEqual([]))

test.each([
  ["080442957X", "080442957X"],
  ["978abcdefghij", null],
  ["9791234567890", null],
])("ISBN-10 conversion handles %s", (input, output) => expect(toIsbn10(input!)).toBe(output))
