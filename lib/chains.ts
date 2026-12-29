/**
 * Touchless car wash chain definitions.
 *
 * Keys match the `parent_chain` field on listings.
 * Used by /chains hub and /chain/[slug] pages.
 *
 * Descriptions support a {count} placeholder that's replaced at render time
 * with the live touchless location count. Use renderChainDescription() below.
 */

export interface Chain {
  name: string;       // exact match to parent_chain in DB
  slug: string;       // URL slug
  description: string; // SEO description — supports {count} placeholder
  /** Not every location has a touchless wash (gas stations, tunnel chains), so
   *  "Is X touchless?" is answered "some are" rather than "yes". */
  someLocations?: boolean;
}

export const CHAINS: Chain[] = [
  {
    name: 'Power Market',
    someLocations: true,
    slug: 'power-market',
    description: 'Power Market operates {count} touchless car wash locations at gas stations across California, Oregon, and Nevada. Part of the H&S Energy Group, all Power Market car washes use Istobal touchless equipment for a safe, scratch-free wash.',
  },
  {
    name: 'Circle K',
    someLocations: true,
    slug: 'circle-k',
    description: 'Circle K is one of the largest convenience store chains in the world, with Touch Free touchless car washes at {count} verified locations, with the most in Minnesota, Illinois, and the Dakotas. Circle K car wash kiosks offer a "Touch Free" option for a high-pressure, brushless, scratch-free automatic wash.',
  },
  {
    name: 'Holiday Stationstores',
    someLocations: true,
    slug: 'holiday-stationstores',
    description: 'Holiday Stationstores, now part of the Circle K family, offers Touch Free car washes at {count} locations across the upper Midwest. Their touchless bays provide a convenient, brushless wash alongside fuel and convenience store services.',
  },
  {
    name: 'Extra Mile',
    someLocations: true,
    slug: 'extra-mile',
    description: 'Extra Mile is Chevron\'s convenience store brand, with {count} locations offering touchless car washes operated by H&S Energy Group. Found primarily in California, these locations feature Istobal touchless equipment.',
  },
  {
    name: 'Pinnacle 365',
    someLocations: true,
    slug: 'pinnacle-365',
    description: 'Pinnacle 365 is an H&S Energy Group convenience store brand with {count} touchless car wash locations in Oregon. Like their sister brand Power Market, all Pinnacle 365 car washes use Istobal touchless technology.',
  },
  {
    name: 'Kwik Trip',
    someLocations: true,
    slug: 'kwik-trip',
    description: 'Kwik Trip is a Midwest convenience store chain offering touchless car washes at {count} locations, mostly in Wisconsin, Minnesota, and Iowa. Known for their clean facilities and competitive pricing, Kwik Trip touchless washes are a popular choice for local drivers.',
  },
  {
    name: 'BP',
    someLocations: true,
    slug: 'bp',
    description: 'Select BP gas stations offer touchless car washes at {count} confirmed locations, mostly in Minnesota, Michigan, Illinois, and Wisconsin, providing a quick and convenient brushless wash alongside fuel.',
  },
  {
    name: 'Elephant Car Wash',
    someLocations: true,
    slug: 'elephant-car-wash',
    description: 'Elephant Car Wash is a well-known car wash chain with {count} touchless locations in the Pacific Northwest and Arizona. Many of their locations offer touchless automatic bays alongside self-serve options, with several sites operating 24 hours a day.',
  },
  {
    name: 'Brown Bear',
    someLocations: true,
    slug: 'brown-bear',
    description: 'Brown Bear Car Wash is a Washington state institution, operating {count} touchless car wash locations across the Puget Sound area and Spokane. Their touchless bays offer a safe, scratch-free clean with self-serve vacuum stations.',
  },
  {
    name: 'Gorilla Wash',
    slug: 'gorilla-wash',
    description: 'Gorilla Wash operates {count} touchless car wash locations across Nebraska, Iowa, and Missouri. Their touch-less automatic bays provide a gentle, brushless clean, with many locations tied in with Kum & Go convenience stores.',
  },
  {
    name: 'Sheetz',
    someLocations: true,
    slug: 'sheetz',
    description: 'Sheetz is a major convenience store chain in the Mid-Atlantic and Midwest, with touchless car washes at {count} locations across Pennsylvania, North Carolina, Ohio, West Virginia, and Virginia. Their automated touchless bays offer a quick, scratch-free wash alongside fuel and made-to-order food.',
  },
  {
    name: 'Autowash',
    slug: 'autowash',
    description: 'Autowash operates {count} automatic touchless car wash locations across Colorado — from Fort Collins and Loveland up north to Denver, Littleton, and Highlands Ranch in the south metro. These locations feature high-pressure touchless automatic bays with no brushes or cloth, keeping your paint scratch-free. Many locations include free self-serve vacuums and detailing bays.',
  },
  {
    name: 'Super Wash',
    slug: 'super-wash',
    description: 'Super Wash is the largest chain of touchless and self-serve car washes in the United States, with {count} confirmed touchless locations, most of them in Ohio, Indiana, and Illinois. These locations feature touchless automatic bays that use high-pressure water and soap — no brushes or cloth — for a safe, scratch-free clean. Many sites are open 24 hours.',
  },
  {
    name: 'Splash Car Wash',
    someLocations: true,
    slug: 'splash-car-wash',
    description: 'Splash Car Wash operates {count} touchless and touch-free car wash locations in New York and Connecticut. Splash offers automatic touchless bays with free vacuums, unlimited membership plans, and oil change services at select sites.',
  },
  {
    name: 'Drive & Shine',
    someLocations: true,
    slug: 'drive-and-shine',
    description: 'Drive & Shine runs car wash and oil change centers in Indiana and Michigan. We list {count} with an exterior touchless automatic bay, along with detailing, oil changes, and unlimited membership plans.',
  },
  {
    name: 'Prestige Car Wash',
    someLocations: true,
    slug: 'prestige-car-wash',
    description: 'Prestige Car Wash has {count} confirmed touchless locations in the Boston area, in Watertown, Canton, and Burlington.',
  },
  {
    name: 'Flagstop Car Wash',
    someLocations: true,
    slug: 'flagstop-car-wash',
    description: 'Flagstop Car Wash is a Virginia chain with 10 locations throughout the Richmond metro area. Most Flagstop sites are express tunnel washes, but their North Chesterfield location (6479 Iron Bridge Rd) offers a dedicated touchless automatic bay — the only one of its kind in the chain. Open 24/7 with free vacuums and unlimited wash membership.',
  },
  {
    name: 'Mr. Magic Car Wash',
    slug: 'mr-magic-car-wash',
    description: 'Mr. Magic Car Wash operates {count} touchless car wash locations across the Pittsburgh area, West Virginia, and Ohio. Known for their touchless automatic bays, free vacuums, and consistent 4+ star ratings, Mr. Magic is a staple for car owners throughout western Pennsylvania.',
  },
  {
    name: "Zappy's Auto Washes",
    slug: 'zappys-auto-washes',
    description: "Zappy's Auto Washes operates {count} touchless car wash locations across northeast Ohio — from Cleveland\'s eastern suburbs through Lake and Geauga counties. These locations offer automatic touchless bays with free self-serve vacuums.",
  },
  {
    name: 'Rocky Mountain Car Wash',
    slug: 'rocky-mountain-car-wash',
    description: 'Rocky Mountain Car Wash operates {count} touchless car wash locations across Wyoming, Montana, and Idaho — from Helena and Belgrade in Montana to Casper, Laramie, Powell, and Riverton in Wyoming. These locations feature touchless automatic bays built to handle tough western weather.',
  },
  {
    name: 'Foam & Wash',
    slug: 'foam-and-wash',
    description: 'Foam & Wash operates {count} touchless car wash locations throughout New York\'s Hudson Valley, including Fishkill, Newburgh, Poughkeepsie, Hyde Park, and Vails Gate. These locations offer automatic touchless bays with free vacuums and unlimited wash plans.',
  },
  {
    name: 'Blue Tide Car Wash',
    slug: 'blue-tide-car-wash',
    description: 'Blue Tide Car Wash operates {count} touchless car wash locations across Sioux Falls, South Dakota. These locations feature automatic touchless bays for a safe, scratch-free wash, along with free self-serve vacuums.',
  },
  {
    name: 'Salty Dog Car Wash',
    slug: 'salty-dog-car-wash',
    description: 'Salty Dog Car Wash operates {count} touchless car wash locations along Florida\'s east coast, including Daytona Beach, New Smyrna Beach, DeLand, DeBary, Edgewater, and Holly Hill. These locations offer automatic touchless bays alongside flex-service detailing.',
  },
  {
    name: 'Auto Spa Speedy Wash',
    slug: 'auto-spa-speedy-wash',
    description: 'Auto Spa Speedy Wash operates {count} touchless car wash locations across the greater St. Louis, Missouri metro area — including St. Peters, St. Charles, Wentzville, Troy, Park Hills, and Farmington. These locations feature automatic touchless bays and free vacuums.',
  },
  {
    name: 'Hy-Vee',
    someLocations: true,
    slug: 'hy-vee',
    description: 'Hy-Vee grocery and fuel stations offer touchless car washes at {count} locations across Minnesota, Iowa, Illinois, Missouri, and Nebraska. These car washes have automatic touchless bays for a safe, scratch-free wash.',
  },
  {
    name: "Terrible's",
    someLocations: true,
    slug: 'terribles',
    description: "Terrible's (Terrible Herbst) operates {count} touchless car wash locations across Nevada, California, and Arizona. Best known in the Las Vegas area, Terrible's offers automatic touchless bays alongside full-service fuel and convenience stores.",
  },
  {
    name: 'Dirtbuster Car Wash',
    slug: 'dirtbuster-car-wash',
    description: 'Dirtbuster Car Wash operates {count} touchless car wash locations across southern Illinois and Indiana — including Mt. Vernon, Paris, Charleston, Linton, Frankfort, Washington, and Sullivan. These locations offer automatic touchless bays.',
  },
  {
    name: 'ProClean Auto Wash',
    slug: 'proclean-auto-wash',
    description: 'ProClean Auto Wash operates {count} touchless car wash locations across the Denver metro area in Colorado — including Aurora, Thornton, Arvada, Edgewater, and Federal Heights. These locations feature automatic touchless bays for a safe, brushless wash.',
  },
  {
    name: 'Power Wash USA',
    slug: 'power-wash-usa',
    description: 'Power Wash USA operates {count} touchless car wash locations across Iowa and Nebraska — including Sioux City, South Sioux City, Blair, Denison, and Sergeant Bluff. These locations offer automatic touchless bays and self-serve detailing.',
  },
  {
    name: 'IQ Car Wash',
    slug: 'iq-car-wash',
    description: 'IQ Car Wash operates {count} touchless car wash locations across Oklahoma, Texas, Kansas, Nebraska, and Georgia. These locations feature automatic touchless bays with high-pressure water jets for a safe, scratch-free wash.',
  },
  {
    name: 'Kent Car Wash',
    someLocations: true,
    slug: 'kent-car-wash',
    description: 'Kent Car Wash operates {count} car wash locations across the West Texas Permian Basin — in Midland, Odessa, and surrounding towns — as part of the Kent Kwik family. Each site lets you choose between touchless (touch-free) and soft-touch automatic bays, with pre-scrub and courtesy dry service, for a safe, scratch-free wash.',
  },
  {
    name: 'Royal Rinse Car Wash',
    slug: 'royal-rinse-car-wash',
    description: 'Royal Rinse Car Wash operates {count} touchless car wash locations across North Carolina, South Carolina, and Virginia — from Goldsboro and Kannapolis up to Williamsburg and Harrisonburg. These locations feature automatic touchless bays.',
  },
  {
    name: "Splash'n Shine",
    slug: 'splash-n-shine',
    description: "Splash'n Shine Car Wash operates {count} automatic touchless car wash locations across the Phoenix metro area in Arizona — including Gilbert, Chandler, Phoenix, and Gold Canyon. These locations feature touchless automatic bays alongside self-serve bays and free vacuums, with 24/7 access.",
  },
  {
    name: 'Wooly Wash',
    slug: 'wooly-wash',
    description: 'Wooly Wash operates {count} touchless car wash locations across southern Illinois — including Carbondale, Marion, Mt. Vernon, Benton, Harrisburg, Carterville, West Frankfort, Carmi, and Du Quoin. These locations offer automatic touchless bays for a safe, scratch-free wash.',
  },
  {
    name: 'Jurassic Car Wash',
    slug: 'jurassic-car-wash',
    description: 'Jurassic Car Wash operates {count} automatic touchless car wash locations in Texas — with sites in Austin, Cedar Park, and San Antonio. Open 24/7, these locations feature touchless automatic bays, oversized self-serve bays, and free vacuums.',
  },
  {
    name: 'Cascade Car Wash',
    slug: 'cascade-car-wash',
    description: 'Cascade Car Wash operates {count} automatic touchless car wash locations across the Dayton and Cincinnati, Ohio metro areas — including Kettering, Englewood, Springboro, Monroe, and Fairfield. These locations feature touchless automatic bays where only water and cleaning agents touch your vehicle, with hours typically 5:30 AM to 11:00 PM daily.',
  },
  {
    name: 'ScrubaDub',
    someLocations: true,
    slug: 'scrubadub',
    description: 'ScrubaDub is a New England car wash chain with {count} locations that offer dedicated touchless (laser wash) bays across Massachusetts and New Hampshire. While most ScrubaDub locations are tunnel washes, select sites also operate touchless in-bay automatic systems — those are what we list here.',
  },
  {
    name: "Johnny's Markets",
    someLocations: true,
    slug: 'johnnys-markets',
    description: "Johnny's Markets is a Michigan convenience-store and fuel chain with {count} touchless car wash locations across the state — from Grand Rapids, Kalamazoo, and Kentwood to Battle Creek, Niles, and Big Rapids. Each location features an automatic touch-free (brushless) wash bay, and several sites also offer self-serve bays alongside fuel and convenience services.",
  },
  {
    name: 'Wash Me!',
    slug: 'wash-me',
    description: 'Wash Me! Car Wash is a northern-Colorado chain with {count} automatic touchless (touch-free) car wash locations across Loveland, Longmont, Greeley, and Evans. Their brushless, scratch-free bays consistently earn high Touchless Satisfaction Scores from local drivers.',
  },
  {
    name: "Kelley's Market",
    someLocations: true,
    slug: 'kelleys-market',
    description: "Kelley's Market is a Midwest convenience-store and fuel chain with {count} touchless car wash locations across Illinois and Wisconsin. Each site offers a brushless, touch-free automatic wash alongside fuel and convenience services.",
  },
  {
    name: 'BellStores',
    someLocations: true,
    slug: 'bellstores',
    description: 'BellStores is an Ohio convenience-store chain offering Touch Free automatic car washes at {count} locations across the state. Their touchless bays deliver a brushless, scratch-free wash alongside fuel and convenience services.',
  },
  {
    name: 'Super Suds Auto Spa',
    slug: 'super-suds-auto-spa',
    description: 'Super Suds Auto Spa operates {count} touchless car wash locations across Ohio, featuring automatic touch-free (brushless) bays for a safe, scratch-free wash.',
  },
  {
    name: 'Precision Wash',
    slug: 'precision-wash',
    description: 'Precision Wash is a New York car wash chain with {count} touchless automatic locations, offering brushless, touch-free washing across the state.',
  },
  {
    name: 'Hoffman Car Wash',
    someLocations: true,
    slug: 'hoffman-car-wash',
    description: "Hoffman Car Wash is a long-running New York Capital Region car wash chain with {count} locations offering touchless automatic bays. Best known for its full-service and express tunnels, Hoffman also operates touch-free brushless washing at these sites.",
  },
  {
    name: 'Mr Sparkle Car Wash',
    slug: 'mr-sparkle-car-wash',
    description: 'Mr Sparkle Car Wash is a Connecticut chain with {count} touchless automatic car wash locations, offering brushless, touch-free washing across the state.',
  },
  {
    name: 'Spritz Car Wash',
    slug: 'spritz-car-wash',
    description: 'Spritz Car Wash operates {count} touchless car wash locations in New York, featuring automatic touch-free (brushless) bays for a scratch-free clean.',
  },
  {
    name: "CC's Touchless Car Wash",
    slug: 'ccs-touchless-car-wash',
    description: "CC's Touchless Car Wash is a touch-free car wash brand with {count} automatic touchless locations across New Jersey and Pennsylvania — touchless washing is right in the name.",
  },
  {
    name: 'Executive Laser Wash',
    slug: 'executive-laser-wash',
    description: 'Executive Laser Wash operates {count} touchless laser-wash locations across Iowa, using automatic touch-free (brushless) LaserWash systems for a scratch-free clean.',
  },
  {
    name: 'Clean Getaway',
    slug: 'clean-getaway',
    description: 'Clean Getaway Car Wash is a Tennessee-based chain with {count} touchless automatic car wash locations, offering brushless, touch-free washing primarily across Middle Tennessee.',
  },
  {
    name: 'Chevron',
    someLocations: true,
    slug: 'chevron',
    description: 'Select Chevron gas stations offer touchless car washes at {count} locations, concentrated in California and Florida, with others in the West and Texas. These touch-free automatic bays provide a quick brushless wash alongside fuel.',
  },
  {
    name: 'Shell',
    someLocations: true,
    slug: 'shell',
    description: 'Select Shell gas stations operate touchless car washes at {count} confirmed locations, with the most in California and Michigan, offering a brushless, touch-free automatic wash alongside fuel.',
  },
  {
    name: 'Mobil',
    someLocations: true,
    slug: 'mobil',
    description: 'Select Mobil gas stations offer touchless car washes at {count} locations across the country, including California, the Northeast, and Florida. These touch-free automatic bays provide a quick brushless wash.',
  },
  {
    name: 'Marathon',
    someLocations: true,
    slug: 'marathon',
    description: 'Select Marathon gas stations offer touchless car washes at {count} confirmed locations, led by Florida. Their touch-free automatic bays deliver a brushless, scratch-free wash alongside fuel.',
  },
  {
    name: 'Castle Wash',
    someLocations: true,
    slug: 'castle-wash',
    description: 'Castle Wash operates {count} touchless car wash locations across Tennessee, pairing automatic touch-free (brushless) bays with express tunnel and self-service options for a safe, scratch-free wash.',
  },
  {
    name: 'Coastal Carolina Car Wash',
    slug: 'coastal-carolina-car-wash',
    description: 'Coastal Carolina Car Wash operates {count} touchless car wash locations in coastal North Carolina, featuring automatic touch-free (brushless) bays for a safe, scratch-free wash.',
  },
  {
    name: 'United Auto Wash',
    slug: 'united-auto-wash',
    description: 'United Auto Wash operates {count} touchless car wash locations across Ohio, featuring automatic touch-free (brushless) bays for a safe, scratch-free wash.',
  },
  {
    name: 'Blue Falls Car Wash',
    slug: 'blue-falls-car-wash',
    description: 'Blue Falls Car Wash operates {count} touchless car wash locations with automatic touch-free (brushless) bays for a safe, scratch-free wash.',
  },
  {
    name: 'Soaps N Suds',
    slug: 'soaps-n-suds',
    description: 'Soaps N Suds operates {count} touchless car wash locations across Virginia, featuring automatic touch-free (brushless) bays for a safe, scratch-free wash.',
  },
  {
    name: 'Gorilla Car Wash',
    slug: 'gorilla-car-wash',
    description: 'Gorilla Car Wash operates {count} touchless car wash locations in Texas, featuring automatic touch-free (brushless) bays for a safe, scratch-free wash.',
  },
  {
    name: 'Super Klean Car Wash',
    slug: 'super-klean-car-wash',
    description: 'Super Klean Car Wash operates {count} touchless car wash locations with automatic touch-free (brushless) bays for a safe, scratch-free wash.',
  },
  {
    name: 'Village Car Wash',
    slug: 'village-car-wash',
    description: 'Village Car Wash operates {count} touchless car wash locations across Kansas and Missouri, featuring automatic touch-free (brushless) bays for a safe, scratch-free wash.',
  },
  {
    name: 'Posh Wash',
    slug: 'posh-wash',
    description: 'Posh Wash operates {count} touchless car wash locations across Massachusetts and Rhode Island, featuring automatic touch-free (brushless) bays for a safe, scratch-free wash.',
  },
  {
    name: 'Soft Touch Auto Wash',
    slug: 'soft-touch-auto-wash',
    description: 'Soft Touch Auto Wash operates {count} touchless car wash locations in Massachusetts, featuring automatic touch-free (brushless) bays for a safe, scratch-free wash.',
  },
  {
    name: 'Hometown Car Wash',
    slug: 'hometown-car-wash',
    description: 'Hometown Car Wash operates {count} touchless car wash locations with automatic touch-free (brushless) bays for a safe, scratch-free wash.',
  },
  {
    name: 'Exxon',
    someLocations: true,
    slug: 'exxon',
    description: 'Exxon-branded fuel stations offer Touch Free touchless car washes at {count} locations, with brushless automatic bays for a safe, scratch-free wash alongside fuel and convenience services.',
  },
  {
    name: 'Sunoco',
    someLocations: true,
    slug: 'sunoco',
    description: 'Sunoco-branded fuel stations offer Touch Free touchless car washes at {count} locations, with brushless automatic bays for a safe, scratch-free wash alongside fuel and convenience services.',
  },
  {
    name: '76',
    someLocations: true,
    slug: '76',
    description: '76-branded fuel stations offer Touch Free touchless car washes at {count} locations, with brushless automatic bays for a safe, scratch-free wash alongside fuel and convenience services.',
  },
  {
    name: 'Speedway',
    someLocations: true,
    slug: 'speedway',
    description: 'Speedway offers Touch Free touchless car washes at {count} locations, with brushless automatic bays for a safe, scratch-free wash alongside fuel and convenience services.',
  },
  {
    name: 'Phillips 66',
    someLocations: true,
    slug: 'phillips-66',
    description: 'Phillips 66-branded fuel stations offer Touch Free touchless car washes at {count} locations, with brushless automatic bays for a safe, scratch-free wash alongside fuel and convenience services.',
  },
  {
    name: 'Valero',
    someLocations: true,
    slug: 'valero',
    description: 'Valero-branded fuel stations offer Touch Free touchless car washes at {count} locations, with brushless automatic bays for a safe, scratch-free wash alongside fuel and convenience services.',
  },
  {
    name: 'ARCO',
    someLocations: true,
    slug: 'arco',
    description: 'ARCO-branded fuel stations offer Touch Free touchless car washes at {count} locations, with brushless automatic bays for a safe, scratch-free wash alongside fuel and convenience services.',
  },
  {
    name: "Haffner's",
    someLocations: true,
    slug: 'haffners',
    description: "Haffner's operates {count} touchless car wash locations across Massachusetts, New Hampshire, and Maine, with automatic touch-free (brushless) bays for a safe, scratch-free wash alongside fuel and convenience services.",
  },
  {
    name: 'Clean2o',
    slug: 'clean2o',
    description: "Clean2o operates {count} touch-free automatic car wash locations across New York's Capital Region, with brushless bays and unlimited wash-club plans for a safe, scratch-free wash.",
  },
  {
    name: 'Delta Sonic',
    someLocations: true,
    slug: 'delta-sonic',
    description: 'Delta Sonic operates {count} car wash locations across New York, Illinois, and Pennsylvania that offer a Basic Touch-Less automatic wash — brush-free and paint-safe — alongside their soft-cloth tunnel and full-service options, with unlimited wash-club plans.',
  },
  {
    name: 'Fleet Farm',
    someLocations: true,
    slug: 'fleet-farm',
    description: 'Fleet Farm is an upper Midwest farm, home, and outdoor retailer. We have confirmed touchless car washes at {count} of its stores in Minnesota, Wisconsin, and Iowa.',
  },
  {
    name: 'Xtreme Clean Auto Wash',
    slug: 'xtreme-clean-auto-wash',
    description: 'Xtreme Clean Auto Wash has {count} touchless car wash locations in Michigan, including Kalamazoo, Portage, Plainwell, and Traverse City.',
  },
  {
    name: 'Grand Prix Auto Wash',
    slug: 'grand-prix-auto-wash',
    description: 'Grand Prix Auto Wash has {count} touchless car wash locations in the northern Detroit suburbs, including Auburn Hills, Lake Orion, Shelby Township, and Milford.',
  },
  {
    name: 'Ultimate Wash',
    slug: 'ultimate-wash',
    description: 'Ultimate Wash has {count} touchless car wash locations in northeast Ohio, including Parma, Stow, Medina, Aurora, and Streetsboro.',
  },
  {
    name: 'Spirit of America Car Wash',
    slug: 'spirit-of-america-car-wash',
    description: 'Spirit of America Car Wash has {count} touchless car wash locations in the Chicago area, including Naperville, Downers Grove, Brookfield, and Streamwood.',
  },
  {
    name: 'Fast Lane Auto Wash',
    slug: 'fast-lane-auto-wash',
    description: 'Fast Lane Auto Wash has {count} touchless car wash locations around Harrisburg and Hershey, Pennsylvania.',
  },
  {
    name: "Sweet Pea's Wash Works",
    slug: 'sweet-peas-wash-works',
    description: "Sweet Pea's Wash Works has {count} touchless car wash locations in the Pittsburgh area and southwestern Pennsylvania, including White Oak, Belle Vernon, and Fairchance.",
  },
  {
    name: 'Niagara Car Wash',
    slug: 'niagara-car-wash',
    description: 'Niagara Car Wash has {count} touchless car wash locations around Erie, Pennsylvania, and in upstate New York, including Rochester, Cicero, and Baldwinsville.',
  },
  {
    name: 'Red Rhino Car Wash',
    slug: 'red-rhino-car-wash',
    description: 'Red Rhino Car Wash has {count} touchless car wash locations in eastern Pennsylvania and New Jersey, including Bensalem, Bristol, Croydon, and Palmyra.',
  },
  {
    name: "Moby's Auto Spa",
    slug: 'mobys-auto-spa',
    description: "Moby's Auto Spa has {count} touchless car wash locations in the Louisville, Kentucky area, including Shepherdsville.",
  },
  {
    name: 'AutoSpa Central Washington',
    slug: 'autospa-central-washington',
    description: 'AutoSpa Central Washington has {count} locations with touchless washing in Yakima, Ellensburg, Selah, and Wenatchee. Some of its sites offer a choice of soft-touch or touchless washing.',
  },
  {
    name: 'Alaska Laser Wash',
    slug: 'alaska-laser-wash',
    description: 'Alaska Laser Wash has {count} touchless car wash locations in Anchorage, Alaska.',
  },
];

const bySlug = new Map(CHAINS.map(c => [c.slug, c]));
const byName = new Map(CHAINS.map(c => [c.name, c]));

export function getChainBySlug(slug: string): Chain | undefined {
  return bySlug.get(slug);
}

export function getChainByName(name: string): Chain | undefined {
  return byName.get(name);
}

/**
 * Renders a chain description, replacing {count} with the actual touchless
 * location count. If count is 0 or undefined, falls back to a neutral phrase.
 */
export function renderChainDescription(description: string, count: number): string {
  if (!count || count <= 0) {
    return description.replace(/\{count\}/g, 'multiple');
  }
  return description.replace(/\{count\}/g, String(count));
}

/**
 * The answer to "Is <chain> touchless?", built from live counts so it can't go
 * stale. Used by the page body and its meta description.
 */
export function chainTouchlessAnswer(chain: Chain, count: number, stateNames: string[]): string {
  const n = `${count} touchless ${chain.name} location${count === 1 ? '' : 's'}`;
  const where =
    stateNames.length === 1 ? ` in ${stateNames[0]}`
    : stateNames.length === 2 ? ` in ${stateNames[0]} and ${stateNames[1]}`
    : ` in ${stateNames.length} states`;
  return chain.someLocations
    ? `Some ${chain.name} locations are touchless, but not all. We list ${n}${where}.`
    : `Yes. We list ${n}${where}.`;
}
