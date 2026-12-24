# Si Geprek — 4-Layer Sprite Generation Prompt & Rigging Bible (Geprekka)

**Scope:** KRL Commuter Line Jabodetabek (100% Offline-First V-Pet)  
**Target Formats:** Rive (`.riv`), Lottie (`.json`), or Layered Canvas / PNG Sprite Sheets  
**Artboard:** `512 × 512 px` square, transparent background, consistent center-bottom feet anchor `(256, 440)`.

---

## 0. Master Style Lock (Prepend to Every Prompt)

> **Style Lock Prefix:**  
> `Clean modern 2D vector game sprite of "Si Geprek", a charming plump cream-white Jakarta commuter chicken mascot with a bright crimson-red comb, warm golden-orange beak and feet, soft cel-shading, crisp dark espresso-ink outlines (3px consistent weight), high readability at 64px–128px mobile UI scale, centered on a pure transparent background, no background scenery, no text, no watermark, Rive/Lottie modular character art style.`

**Fixed Palette Tokens:**
- Body Feather: `#FFFBF2` (highlight `#FFFFFF`, shadow `#F0E4CE`)
- Comb & Wattle (KRL Red): `#D92B2B` (shadow `#A61B1B`)
- Beak & Feet: `#F59E0B` (shadow `#D97706`)
- Outline Ink: `#1C1917` (never pure `#000000`)

---

## 1. Layer 1 — `Base_Body` (Postures & Motion Anchors)
*Export with blank face area (no eyes/mouth) and clear head/chest anchor space so Layers 2–4 snap cleanly.*

| Asset Slug | Anchor / Pivot | Generation Prompt |
|---|---|---|
| `body_idle_calm` | `(256, 440)` | `[Style Lock], standing upright relaxed plump chicken body facing 3/4 right, wings tucked neatly at sides, blank face area without eyes or beak, ready for layered face rig, subtle breathing stance` |
| `body_bench_sit` | `(256, 430)` | `[Style Lock], cute plump chicken body sitting comfortably cross-legged on a minimal station bench silhouette, relaxed wings resting on lap, blank face area without eyes` |
| `body_standing_grip` | `(256, 440)` | `[Style Lock], chicken body standing upright with one wing raised holding a minimal overhead KRL commuter handgrip strap, gentle balance posture, blank face area` |
| `body_sprint_45` | `(256, 440)` | `[Style Lock], dynamic 45-degree forward-leaning roadrunner sprint pose, blurred cartoon running feet, small comic dust puffs behind heels, one wing pumping, blank face area` |
| `body_dodge_balance` | `(256, 440)` | `[Style Lock], nimble tightrope-walking dodge pose with both wings stretched sideways for balance, one foot lifted mid-step, energetic commuter agility, blank face area` |
| `body_crowded_tuck` | `(256, 440)` | `[Style Lock], compact squeezed-in standing pose, elbows and wings tucked tightly against torso, slightly ruffled side feathers, tense posture, blank face area` |
| `body_geprek_pancake` | `(256, 420)` | `[Style Lock], comedic flattened pancake-thin chicken body squished flat vertically against an invisible glass train door, splayed wings pressed outward, tiny floating cartoon chili & cobek silhouette icon at top right, blank face area` |
| `body_sleep_depot` | `(256, 445)` | `[Style Lock], cozy curled-up sleeping chicken tucked into a round feather ball inside a minimal dark-slate KRL train depot shed arch, peaceful closed wings, tiny floating Zzz bubble` |
| `body_jump_celebrate` | `(256, 435)` | `[Style Lock], joyful mid-air celebratory hop pose, both wings raised happily, subtle emerald-green tap-out gate glow arc beneath feet, blank face area` |

---

## 2. Layer 2 — `Face_Expression` (Anchored at Head Center `256, 195`)
*Export as isolated transparent overlays sized to fit cleanly onto all `Base_Body` poses.*

| Expression Slug | Used By States | Generation Prompt |
|---|---|---|
| `face_chill` | `DENSITY_1_SEPI`, `DENSITY_2_LONGGAR` | `Isolated 2D vector cartoon chicken facial expression overlay on transparent background, happy half-closed relaxed eyes, content smiling orange beak, rosy cheeks, matching 3px #1C1917 ink outlines` |
| `face_focused` | `DENSITY_3_SEDANG`, `TRANSIT_03_DURI` | `Isolated 2D vector cartoon chicken face overlay on transparent background, determined alert round eyes looking slightly forward, closed confident orange beak, clean commuter focus` |
| `face_sweat_tense` | `DENSITY_4_PADAT`, `STATUS_LAST_TRAIN` | `Isolated 2D vector cartoon chicken face overlay on transparent background, wide nervous eyes, tightly clenched beak, single cyan cartoon sweat drop beside temple` |
| `face_geprek_bulge` | `DENSITY_5_GEPREK` | `Isolated 2D vector cartoon chicken face overlay on transparent background, hilarious wide bulging googly eyes pressed against glass, squished open beak gasping, tiny ghost-soul puff floating above head` |
| `face_sprint_fierce` | `TRANSIT_01_MANGGARAI`, `STATUS_HURRY_UP` | `Isolated 2D vector cartoon chicken face overlay on transparent background, fierce anime-style determined angled eyebrows, wide shouting beak, energetic battle spirit` |
| `face_dizzy_compass` | `TRANSIT_04_KAMPUNG_BANDAN` | `Isolated 2D vector cartoon chicken face overlay on transparent background, confused mismatched eyes looking up and down with a small floating question mark, puzzled beak` |
| `face_happy_sparkle` | `TRANSIT_05_ARRIVED`, `PET_FEED_JAGUNG` | `Isolated 2D vector cartoon chicken face overlay on transparent background, joyful curved ^ ^ eyes, beaming open beak, tiny warm fire-heart sparkle floating near cheek` |
| `face_poke_squish` | `PET_POKE_REACT` | `Isolated 2D vector cartoon chicken face overlay on transparent background, surprised > < squeezed eyes, funny O-shaped startled beak, comical rubber-chicken reaction` |

---

## 3. Layer 3 — `Head_Slot` (Anchored at Crown `256, 125`)
*Independent transparent headgear sprites so cosmetics combine freely with every posture.*

| Cosmetic Slug | Unlock Source | Generation Prompt |
|---|---|---|
| `headband_manggarai` | `STATION_MASTERY` (10x `MRI`) | `Isolated 2D vector game accessory sprite on transparent background, bold crimson-red cloth martial-arts headband tied with two fluttering wind-swept tails at the back, crisp #1C1917 3px outline, clean cel-shading, positioned for a round cartoon chicken forehead` |
| `topi_proyek` | `SHOP_JAGUNG` (25 Jagung) | `Isolated 2D vector game accessory sprite on transparent background, bright construction-yellow safety hard hat helmet with a small front brim and subtle glossy highlight, crisp #1C1917 3px outline, sized for a round cartoon chicken head` |
| `helm_ojol` | `SHOP_JAGUNG` (45 Jagung) | `Isolated 2D vector game accessory sprite on transparent background, emerald-green Jakarta ride-hailing half-face motorcycle helmet with a raised tinted visor and white side stripe, crisp #1C1917 3px outline` |
| `hoodie` | `LEVEL_MILESTONE` (Lv. 5) | `Isolated 2D vector game accessory sprite on transparent background, cozy charcoal-grey commuter zip-up hood frame with dangling white drawstrings, crisp #1C1917 3px outline, hollow face opening for modular character layering` |

---

## 4. Layer 4 — `Chest_Prop_Slot` (Anchored at Chest `256, 305`)
*Independent foreground props layered over the chicken's torso.*

| Prop Slug | Unlock Source | Generation Prompt |
|---|---|---|
| `lanyard_kmt` | `STARTER` | `Isolated 2D vector game prop sprite on transparent background, Jakarta office commuter neck lanyard strap in crimson-red holding a white ID card badge with miniature photo block, crisp #1C1917 3px outline` |
| `tas_depan` | `SHOP_JAGUNG` (20 Jagung) | `Isolated 2D vector game prop sprite on transparent background, compact navy-blue everyday commuter backpack worn on the front chest with curved shoulder straps and silver zipper pocket, crisp #1C1917 3px outline` |
| `es_teh` | `SHOP_JAGUNG` (15 Jagung) | `Isolated 2D vector game prop sprite on transparent background, iconic Indonesian iced sweet tea inside a clear tied plastic bag with ice cubes and a striped red-white straw, crisp #1C1917 3px outline` |
| `gorengan` | `SHOP_JAGUNG` (30 Jagung) | `Isolated 2D vector game prop sprite on transparent background, warm brown paper street-snack bag filled with crispy golden Indonesian gorengan fritters and a tiny green bird's-eye chili peeking out, crisp #1C1917 3px outline` |
| `kmt_card` | `LEVEL_MILESTONE` (Lv. 10) | `Isolated 2D vector game prop sprite on transparent background, sleek red-and-white Jakarta KRL commuter tap card (KMT) angled slightly forward with subtle green contactless NFC wave arcs, crisp #1C1917 3px outline` |

---

## 5. Scene & State Prop Overlays (Optional Accent Layer)
Used strictly by Priority 1 & 2 states without multiplying body/cosmetic sprites:
- **`prop_manggarai_stairs`**: Minimal angled metallic escalator step silhouette + 2 comic speed lines (`TRANSIT_01_MANGGARAI`).
- **`prop_tanah_abang_karung`**: Two oversized woven cream textile cargo sacks leaning at bottom-left/right (`TRANSIT_02_TANAH_ABANG`).
- **`prop_duri_pocketwatch`**: Tiny gold pocket watch with ticking motion lines (`TRANSIT_03_DURI`).
- **`prop_kpb_signpost`**: Mini dual-arrow platform sign pointing "ATAS / BAWAH" (`TRANSIT_04_KAMPUNG_BANDAN`).
- **`prop_last_train_lantern`**: Warm glowing amber mini station lantern held at wingtip (`STATUS_LAST_TRAIN`).
- **`prop_hurry_shoe`**: Single untied sneaker trailing slightly behind running foot (`STATUS_HURRY_UP`).

---

## 6. Rive / Lottie Rigging & Export Checklist
1. **Z-Order Stack (Bottom → Top):** `Perch_Backdrop` → `Base_Body` → `Face_Expression` → `Head_Slot` → `Chest_Prop_Slot` → `FX_Overlay` (sweat, fire heart, dust puffs, chili icon).
2. **State Machine Inputs (Rive):**
   - `stateIndex` (Number `0–13`, mapped 1:1 from `resolveSiGeprekState()`)
   - `headSlot` (Number `0–4`)
   - `chestPropSlot` (Number `0–4`)
   - `triggerPoke` (Trigger → vertical squash `scaleY: 0.78`, `scaleX: 1.18`, spring back 380ms)
   - `triggerFeed` (Trigger → chew jaw cycle + emit 3 fire-heart particles)
3. **Performance Budget:** Keep combined `.riv` binary `< 180 KB` and use vector shapes + transform-only keyframes so animations hold 60fps even on budget Android phones inside KRL tunnels.
