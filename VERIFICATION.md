# Item verification log

**Checked:** 2026-11-26, City of Toronto Waste Wizard (toronto.ca/WasteWizard)
**Result:** 40/40 items match Waste Wizard after the fixes below.

## Yes/no questions in place of "What is it mostly?" (version 0.4.0, 2026-12-12, questions only)
The four-way choice overlapped (a pizza box read as a takeout container), so three yes/no questions replace it, asked in order. No bin, item route ending (`exitNode`), reason or alcohol/hazard rule changed, and every item still reaches its own bin, so no item needed a new Waste Wizard check.
| Question (Chapter 2) | Examples | Yes goes to |
|---|---|---|
| Is it food, a diaper or pet waste? | scraps, bones, eggshells, coffee grounds, tea bags | Green Bin |
| Is it paper or cardboard? | boxes, flyers, paper plates, tissues (not paper cups or cartons) | the paper questions |
| Is it packaging? | bottle, can, jar, tub, tube, cup, carton, takeout container, wrapper, chip bag, grocery bag | the packaging questions |
No to all three goes to the Garbage. Every item now has one route: the cereal box, tissue box and paper towel roll are cardboard, so they no longer also count as packaging (`alsoExitNodes` removed; both routes ended in the Blue Bin, so no bin changed). Checked on toronto.ca the same day: food-soiled pizza boxes and clean tissues go in the Green Bin.

## "Can't empty it now" is a right answer (version 0.4.0, 2026-12-12, scoring only)
Toronto's Blue Bin page (toronto.ca, what goes in my blue bin, checked 2026-12-12) says food and drink packaging must be empty and rinsed, "otherwise, place in garbage", because leftovers soak into paper and can ruin a whole batch of recycling. So answering "Can't empty it now" and putting the item in the Garbage now scores +10 and counts as right (was +5 and not right), in Learn the Rules. The result title reads "✓ That’s OK" on the green card. Bin Day has a sink, so its "Can't Empty" button (with Carry It) was removed the same day: the player empties the item there. A full container in the Blue Bin still scores 0 with a splash. No item, bin or route changed.

## Bin colours (version 0.3.2, 2026-12-10, colours only)
No rule changed. Only the colours of two bin buttons, so white text on them reaches 4.5:1 (SPEC 16.3).
| Bin | Before | After | White text |
|---|---|---|---|
| Green Bin (`green`) | `#2E8B3A` | `#2A8035` | 5.0:1 |
| Special drop-off (`special`) | `#C77700` | `#A86400` | 4.7:1 |

## Lids (checked 2026-12-03, Toronto Waste Wizard)
| Rule | Before | Waste Wizard says | Change |
|---|---|---|---|
| Blue Bin note on lids (`leaf-packaging-blue`) | "Keep lids on." for every Blue Bin item (later: "...Remove metal lids from glass jars and bottles.") | Glass jars: "Lids off". Plastic tub and jar lids: "Lids on" | Note is now "Keep lids on plastic containers. Take metal lids off glass jars." Matches the glass sauce jar's `remove-lid` step |

## Lids at home (checked 2026-12-13, Circular Materials, Toronto residential recycling since 2026-01-01)
| Item | Circular Materials says | In the game |
|---|---|---|
| Paper hot and cold drink cups | Accepted; remove lids | Coffee cup: lid off, pour, the lid stays off |
| Milk and juice cartons | Accepted; keep lids on | Milk carton: lid off, pour, the cap goes back on |
| Plastic bottles | Accepted; keep lids on | Water bottle: lid off, pour, the lid goes back on |
| Glass jars | Accepted; lids off | Pasta sauce jar: lid off, scrape, the lid stays off |

## Changes made after the check
| Item / rule | Before | Waste Wizard says | Change |
|---|---|---|---|
| Flow step 6 | Black foam and foam packing peanuts → Garbage | Styrofoam peanuts → Blue Bin (in a tied clear bag); black plastic (bags, coffee lids) → Blue Bin | Step 6 now only asks about cups, cutlery or bags labelled compostable |
| Foam takeout container | Reason said black foam is garbage | Foam packaging → Blue Bin | Removed the black foam note |
| AA batteries | No prep step | Household hazardous waste; tape the positive terminal | Added `tape` step |
| "Phone battery or vape" | One item | Lithium-ion batteries → HHW. Vapes with removable batteries: battery to HHW, rest to Garbage. Built-in battery → HHW | Renamed to "Lithium-ion battery (phone or laptop)" (`lithium-battery`) to avoid the vape split |
| Expired medication | Pharmacy take-back | Household hazardous waste | Reason now says HHW (pharmacies as an extra option) |
| Wine bottle | Return for deposit | Not accepted; return to The Beer Store | Reason names The Beer Store |

## Confirmed as-is
Plastic water bottle, pop can, glass jar (and metal lid), cereal box, milk carton, flyers, banana, fruit core, eggshell, bones → as listed.
Paper coffee cup, chip bag, toothpaste tube, foam takeout, plastic bag → Blue. Tissue, coffee grounds, diaper, dog poop, food-soiled pizza box → Green (clean pizza box → Blue).
Compostable paper cup, baby wipes, face mask, mug, drinking glass, clothing, toys, wooden chopsticks, hair → Garbage.
Chargers → Electronics. Paint, syringes, propane, fluorescent tubes, spray paint → Household Hazardous Waste.

Not in Waste Wizard search: paper towel soiled with cleaning chemicals. Source: City of Toronto Green Bin page ("if soiled with chemicals such as cleaning products, place in the Garbage Bin").

## New 2026 items to consider adding (all Blue Bin per Waste Wizard)
- Coffee pods, any material, including "compostable" pods (empty, lids on)
- Black plastic coffee lids and black plastic bags
- Foam packing peanuts (in a tied clear bag)
## v0.3.0 (2026-12-04): levels redesigned, five paper items added
Levels now mix bins and rise in difficulty: 1 Basics, 2 Everyday mix-ups, 3 Toronto surprises, 4 Details matter. No existing bin or route changed. The light bulb was renamed "Light bulb (any kind)" and its reason now says all bulb types are household hazardous waste.

Checked in Waste Wizard on 2026-12-04 (each searched on its own, full instruction read):
| Item | Waste Wizard says | exitNode |
|---|---|---|
| Used paper napkin | "paper napkins" → Green Bin. If soiled with chemicals such as cleaning products → Garbage | `leaf-tissue-green` |
| Paper plate with food on it | "paper plates (food-soiled)" → Green Bin. If lined with wax or plastic (rip slowly to check) → Garbage | `leaf-paper-green` |
| Clean paper plate | "paper plates (unsoiled)" → Blue Bin. Empty and free from food residue | `leaf-paper-blue` |
| Empty paper towel roll | "paper towel rolls" → Blue Bin. Flatten. Empty. | `leaf-paper-blue` |
| Empty tissue box | "tissue boxes" → Blue Bin. Flatten. Empty. | `leaf-paper-blue` |
| Light bulb (any kind) | "light bulbs, incandescent, halogen, LED (and more)" → Household Hazardous Waste: Drop-Off Depots, Community Environment Days, or a retailer that accepts lighting. Fluorescent bulbs and CFLs → Household Hazardous Waste | `leaf-special` |