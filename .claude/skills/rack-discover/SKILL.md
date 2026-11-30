---
name: rack-discover
description: Find new clothing labels outside SSENSE that match the wardrobe in this repo's recommender. Use when the user asks for new brands, new styles, labels SSENSE does not carry, or "what else is out there" for Rack.
---

# Find new labels for Rack

`just rack brands` scores every designer SSENSE lists. This skill looks outside SSENSE for labels with the same traits, and writes leads for the user to review. It does not change the profile, the catalog or the picks.

## Before you search

1. Read `gender`, `brands.include`, and `block.designers` from `profile.json`. Do not copy its sizes or measurements anywhere.
2. Read `packages/recommender/data/brands.json`. If it is missing or older than 7 days, ask the user to run `just rack brands` first.
3. From the top 20 brands, write down the traits that repeat in `reasons` (for example: black, denim, wide cut, leather, workwear, $300–700), and the brand names.

## Search

1. Search stores and press that cover these labels: Dover Street Market, END., Haven, LN-CC, Antonioli, H. Lorenzo, Nubian, Graduate Store, 032c, Highsnobiety, Hypebeast, Dazed, i-D, Business of Fashion.
2. Use only brand names, product types and style words in queries. Never put the user's name, sizes, measurements, address or account details in a query.
3. Look for labels that appear next to the top brands, or that share at least two of the repeated traits.
4. Skip labels already in `brands.json`, already owned (the catalog notes), or in `block.designers`.

## Write the leads

Append to `packages/recommender/data/leads.md` (not committed), under a heading with today's date. Write at most 10 leads, one short paragraph each. Give the label name and its home country. Name the traits it shares with the wardrobe and the top brand it sits next to. Add two source links from different sites. Check `https://www.ssense.com/en-us/<gender>/designers/<slug>` in the selected department. A redirect to `/en-us/<gender>` means that the department does not list the designer.

Then tell the user how many leads you wrote. A label SSENSE carries can go into `profile.json` → `brands.include`, so `just rack scan` lists it. The user makes that change, not you.

## Rules

Read only: never add to a bag, sign in or buy anything. When a search comes back empty, say "I did not find" rather than "does not exist".
