# Photo credits and image corrections (8 Nov 2026)

## Why this changed

The client rejected all photographs taken from the old website. On 8 Nov 2026 every remaining
old-site photo was removed from the site. The resort's own photos (the new uploaded collection and
the Drive originals) were kept. Underwater photos of the Red Sea under a licence that allows
commercial use were added only where the resort has no photos of its own: diving.

## Old-site photos removed (21)

`resort/steps`, `resort/lawn`, `resort/flowers-sea`, `resort/hillside`, `beach/jetty-boats`,
`dining/beach-restaurant`, `diving/01` to `diving/13`, `water-sports/01`, `safari/01`.

- Backup (not in the repo): `D:\SharksBay\rejected-old-site-2026-11-08\`
- The Gallery's "Diving" and "Activities" tabs held only old-site photos, so they were removed.
  `/gallery/diving` and `/gallery/activities` (plus the Arabic versions) now redirect to the experience
  pages (`public/_redirects`).
- Desert Safari has no approved photo yet. The Experiences block is text-only, and the safari page
  and homepage tile show the existing "photo coming" placeholder until the resort supplies one.

## Dining card (Our History "Today")

The card used `dining/basata-night`, which shows the lit rock garden and waterfall, not dining. It now
uses `day/basata-bar`, the resort's own photo of the Basata Café bar. `dining/basata-night` was also
removed from the Dining page and recategorised as a resort photo. It still appears where it is
described as the garden at night.

## Licensed Red Sea photos (7)

All by **Diego Delso** (delso.photo), licence **CC BY-SA 4.0**
(https://creativecommons.org/licenses/by-sa/4.0/), via Wikimedia Commons. Commercial use is allowed with
attribution, and adaptations must use the same licence.

| Key | Subject | Place, date | Source |
|---|---|---|---|
| `redsea/butterflyfish` | Masked butterflyfish (Chaetodon semilarvatus) | Temple reef, Sharm El Sheikh, 26 Mar 2022 | https://commons.wikimedia.org/wiki/File:Peces_mariposa_del_mar_Rojo_(Chaetodon_semilarvatus),_Temple,_Sharm_el-Sheij,_Egipto,_2022-03-26,_DD_16.jpg |
| `redsea/table-coral` | Table coral (Acropora hyacinthus) | Ras Mohammed NP, 28 Mar 2022 | https://commons.wikimedia.org/wiki/File:Coral_(Acropora_hyacinthus),_parque_nacional_Ras_Muhammad,_Egipto,_2022-03-28,_DD_97.jpg |
| `redsea/sea-fan` | Sea fan (Annella mollis) | Ras Mohammed NP, 28 Mar 2022 | https://commons.wikimedia.org/wiki/File:Coral_(Annella_mollis),_parque_nacional_Ras_Muhammad,_Egipto,_2022-03-28,_DD_111.jpg |
| `redsea/lionfish` | Lionfish (Pterois miles) | Temple reef, Sharm El Sheikh, 26 Mar 2022 | https://commons.wikimedia.org/wiki/File:Pez_fuego_diablo_(Pterois_miles),_Temple,_Sharm_el-Sheij,_Egipto,_2022-03-26,_DD,_DD_20.jpg |
| `redsea/moray` | Giant moray (Gymnothorax javanicus) | Ras Katy, Sharm El Sheikh, 26 Mar 2022 | https://commons.wikimedia.org/wiki/File:Morena_gigante_(Gymnothorax_javanicus),_Ras_Katy,_Sharm_el-Sheij,_Egipto,_2022-03-26,_DD_83.jpg |
| `redsea/anemone` | Sea anemone (Heteractis crispa) | Ras Mohammed NP, 29 Mar 2022 | https://commons.wikimedia.org/wiki/File:An%C3%A9mona_de_mar_(Heteractis_crispa),_parque_nacional_Ras_Muhammad,_Egipto,_2022-03-29,_DD_43.jpg |
| `redsea/pufferfish` | Starry pufferfish (Arothron stellatus) | Ras Katy, Sharm El Sheikh, 26 Mar 2022 | https://commons.wikimedia.org/wiki/File:Pez_globo_(Arothron_stellatus),_Ras_Katy,_Sharm_el-Sheij,_Egipto,_2022-03-26,_DD_119.jpg |

**Changes made:** downloaded from Commons (not hotlinked), resized to 3,200 px wide, and cropped on display
by CSS `object-fit`. Originals and metadata are kept in `D:\SharksBay\licensed\`.

**How the site credits them:**

- A small caption on every instance reads "Diego Delso, delso.photo · CC BY-SA 4.0". The admin editor
  cannot change it (`data-no-cms`).
- The gallery lightbox includes the credit.
- The diving page has a credits line with links to each source and the licence. It notes that the
  photos show the Red Sea around Sharm and Ras Mohammed, not the resort.

**Author's requests (from his Commons pages):**

- He asks to be told of uses by email (diego(at)delso.photo). The resort should send this; it was not
  sent for them.
- He asks that his photos not be used on Facebook. Do not post these images there, including in shared
  link previews (they are not used as `og:image` anywhere).

**Where they appear:**

- Our History "Today" diving card: butterflyfish.
- Homepage diving tile: butterflyfish.
- Experiences page diving block: table coral, butterflyfish and lionfish.
- Diving experience page: table-coral hero and gallery.
