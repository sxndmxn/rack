// The Obsidian Base that shows the catalog as tables. It filters on its own folder, so it works in any vault.

const BASE_FILE = "Wardrobe.base"

const BASE = `filters:
  and:
    - file.inFolder(this.file.folder)
    - 'file.ext == "md"'
    - 'brand != null'

properties:
  note.brand:
    displayName: Brand
  note.name:
    displayName: Name
  note.kind:
    displayName: Kind
  note.color:
    displayName: Color
  note.size:
    displayName: Size
  note.status:
    displayName: Status
  note.price:
    displayName: Paid
  note.acquired:
    displayName: Acquired
  note.sources:
    displayName: Sources

views:
  - type: table
    name: "By kind"
    groupBy:
      property: kind
      direction: ASC
    sort:
      - property: brand
        direction: ASC
      - property: name
        direction: ASC
    order:
      - brand
      - name
      - color
      - size
      - status
      - price
      - acquired
    summaries:
      price: Sum

  - type: table
    name: "By brand"
    groupBy:
      property: brand
      direction: ASC
    sort:
      - property: kind
        direction: ASC
    order:
      - name
      - kind
      - color
      - size
      - status

  - type: table
    name: "To check"
    filters:
      and:
        - 'status == "check"'
    order:
      - brand
      - name
      - color
      - size
      - sources
`

export { BASE_FILE, BASE }
