// SAMPLE DATA: made-up reviews from fictional customers, so product pages don't start
// empty in development. Not real customer reviews: remove before launch.
// The seed turns these into product_reviews rows. The same products always get the
// same reviews (picks are hashed from the product slug), so re-seeding is stable.
import type { UserData } from "./people";
import type { ProductData } from "./products";

// Fictional reviewers. They have accounts so the one-review-per-customer rule holds.
const reviewerNames = [
  "Jordan Kim", "Maria Lopez", "Sam Whitfield", "Danielle Brooks", "Kevin Tran", "Rachel Goldberg",
  "Marcus Johnson", "Hannah Schultz", "Priyanka Desai", "Tom Hadley", "Erin O'Connell", "Luis Ramirez",
  "Megan Carter", "Andre Williams", "Sofia Rossi", "Chris Nakamura", "Beth Anderson", "Omar Haddad",
  "Lauren Mitchell", "Greg Patterson", "Nina Kowalski", "Jamal Reed", "Claire Dubois", "Tyler Grant",
  "Aisha Bello", "Ryan Foster", "Kate Sullivan", "Diego Herrera", "Molly Chen", "Ben Okafor",
  "Laura Jensen", "Victor Petrov", "Grace Lee", "Paul Morrison", "Tasha Coleman", "Eli Navarro",
];

const email = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`;
const shortName = (name: string) => {
  const [first, last] = name.split(" ");
  return `${first} ${last[0]}.`;
};

export const reviewers: (UserData & { authorName: string })[] = reviewerNames.map((name) => ({
  name,
  email: email(name),
  authorName: shortName(name),
}));

type Line = [title: string, body: string];
type Templates = { great: Line[]; good: Line[]; mixed: Line[]; poor: Line[] };

// {cat} is replaced with a cat's name. Keep text true of any product in the group.
const T: Record<string, Templates> = {
  wet: {
    great: [
      ["Licks the bowl clean", "{cat} is a picky eater and this is the one food he never walks away from. He finishes every bite and then checks the bowl twice."],
      ["Finally, a food she eats", "We tried six or seven brands before this. {cat} actually comes running when she hears the can open now. Texture is soft and easy to mash for her."],
      ["Great for getting water in", "Our vet wanted more moisture in {cat}'s diet. He eats this happily twice a day and the litter box tells me he's well hydrated."],
      ["Consistent quality", "Been buying this for over a year. Every can looks and smells the same, which matters with a cat who notices everything."],
      ["Senior cat approved", "{cat} is 14 and has lost a few teeth. This is easy for her to eat and she's kept her weight steady."],
    ],
    good: [
      ["Good food, a bit pricey", "{cat} likes it a lot. I'd give five stars if the case price were a little lower, but it's worth it for a cat who actually eats."],
      ["Most flavours are a hit", "She loves most of the flavours. One she won't touch, so I give those to the neighbour's cat. Otherwise a solid everyday food."],
      ["Solid choice", "Good ingredients for the price and {cat} eats it well. Cans are easy to open and portion."],
    ],
    mixed: [
      ["Hit or miss", "{cat} ate it eagerly for a week, then decided she was bored. Cats, right? Food seems fine, it just didn't stick."],
      ["Okay, smells strong", "My cat eats it but the smell is strong when you open the can. Not a deal breaker."],
    ],
    poor: [
      ["Not for my cat", "{cat} sniffed it and walked away every time. Ended up donating the rest of the case to a shelter."],
      ["Upset his stomach", "Switched slowly over a week but {cat} still had loose stools. Went back to his old food and he was fine. Might suit other cats."],
    ],
  },
  dry: {
    great: [
      ["Healthy coat, happy cat", "{cat} has been on this for about six months. Her coat is soft and shiny and she's at a steady weight. She crunches through it happily."],
      ["Good for free feeding", "I leave a measured amount out during the day and {cat} grazes on it. Bag reseals well and the kibble stays fresh."],
      ["Smooth switch", "Mixed it in over ten days like the bag says. No tummy trouble at all and he prefers it to his old food now."],
      ["Fewer hairballs", "Not sure if it's the food or the brushing, but we've seen far fewer hairballs since switching. {cat} loves the taste."],
      ["Reliable everyday food", "Two cats, both eat it with no complaints. Good size kibble, not too much dust at the bottom of the bag."],
    ],
    good: [
      ["Cat likes it", "{cat} eats it well and her energy is good. Docking a star because the larger bag is hard to store."],
      ["Good value", "Decent food at a fair price. {cat} isn't wild about it like treats, but eats every meal."],
      ["Works for us", "Kibble size is good for a small cat. She finishes her bowl. Would buy again."],
    ],
    mixed: [
      ["Kibble a bit big", "My kitten struggles a little with the kibble size. She eats it, just slowly. Adult cats probably fine."],
      ["She eats around it", "{cat} eats it but only when she's really hungry. Prefers her wet food by a mile."],
    ],
    poor: [
      ["Vomiting after meals", "{cat} threw up a few times in the first week. Might be the switch, but we went back to the old food."],
      ["Didn't like it", "Neither of my cats would eat more than a few pieces. Bag mostly went to waste."],
    ],
  },
  topper: {
    great: [
      ["Gets her eating again", "{cat} had gone off her food. A little of this on top and she cleans the bowl. Game changer for a fussy eater."],
      ["A little goes a long way", "I use a small amount on each meal and the bag lasts weeks. {cat} goes crazy for it."],
      ["Great with dry food", "Mixing this into dry kibble made {cat} actually interested in mealtimes again."],
    ],
    good: [
      ["Works, but pricey", "Does exactly what it says and {cat} loves it. Expensive per ounce so I use it sparingly."],
      ["Good motivator", "Good for tempting him to eat. Some pieces are a bit crumbly at the bottom of the pack."],
    ],
    mixed: [
      ["Only eats the topper", "{cat} now licks off the topper and leaves the food underneath. Clever cat, less clever owner."],
    ],
    poor: [
      ["Not interested", "Tried it on three different meals. {cat} wasn't impressed at all."],
    ],
  },
  treats: {
    great: [
      ["She comes running", "Shake the bag and {cat} appears from anywhere in the house. Perfect for getting her into the carrier."],
      ["Best training treat", "I use these to train {cat} to sit and high-five. Small enough that a few a day doesn't add up."],
      ["Great for pills", "Hid a tablet in one of these and {cat} didn't even notice. Worth it for that alone."],
      ["Daily ritual", "We do treat time every evening and {cat} reminds me if I forget. Bag stays fresh to the end."],
    ],
    good: [
      ["Loves them, pricey", "{cat} loves these, but they disappear fast. I'd buy the bigger size next time."],
      ["Good treat", "Both cats enjoy them. One of the flavours is more popular than the other."],
    ],
    mixed: [
      ["Only one cat likes them", "{cat} loves them, my other cat ignores them. So, half a success."],
    ],
    poor: [
      ["Not a hit", "Opened the bag and {cat} sniffed and walked off. Maybe it's just him."],
    ],
  },
  vetDiet: {
    great: [
      ["Prescribed and working", "Our vet put {cat} on this and his follow-up tests improved within a couple of months. He eats it without fuss, which was my biggest worry."],
      ["Easy refills", "Prescription was checked with our vet in a day and the food arrived two days later. {cat} likes the taste, which is half the battle with a prescription diet."],
      ["Made a real difference", "{cat} has been on this diet for a year on our vet's advice. She's doing well and eats it happily."],
    ],
    good: [
      ["Works, cat tolerates it", "Doing what the vet wanted. {cat} isn't excited about it but eats it every day."],
      ["Good, wish it were cheaper", "Our vet recommends this and it seems to help. It's expensive, but that's the case with any prescription food."],
    ],
    mixed: [
      ["Hard to get her to eat it", "Our vet wants her on it, but {cat} needs some coaxing. Warming the food slightly helps."],
    ],
    poor: [
      ["Refused it", "{cat} refused to eat it after a few days. Our vet switched us to a different brand of the same kind of diet."],
    ],
  },
  litter: {
    great: [
      ["Clumps hard, low dust", "Firm clumps that don't crumble when you scoop, and very little dust. The whole box stays fresh for longer than our old litter."],
      ["No more smell", "Two cats, one box, and the apartment doesn't smell. Honestly impressed. {cat} took to it straight away."],
      ["Easy to scoop", "Clumps come out in one piece and the rest of the litter stays clean. Less waste than our last brand."],
      ["Cat accepted it right away", "Was worried {cat} would protest the switch, but she used it the first day. Very little tracking."],
    ],
    good: [
      ["Good, some tracking", "Clumps well and controls odour. Some bits get tracked out of the box, so I added a litter mat."],
      ["Works well", "Does the job well. The bag is heavy to carry up the stairs, but that's litter for you."],
      ["Solid litter", "Good odour control for a single cat. With two I need to change it a bit more often."],
    ],
    mixed: [
      ["Okay odour control", "Clumps fine but by day four the smell creeps back. Fine if you scoop twice a day."],
      ["Dustier than expected", "Works okay, but there's a puff of dust when I pour it. Not ideal for my allergies."],
    ],
    poor: [
      ["Clumps fall apart", "The clumps break up when scooping and leave a mess in the box. Won't buy again."],
      ["Cat refused it", "{cat} went next to the box instead of in it. Switched back and the problem stopped."],
    ],
  },
  supplies: {
    great: [
      ["Well made", "Sturdy, well finished and exactly as pictured. {cat} took to it within a day."],
      ["Does the job perfectly", "Exactly what I needed. Good quality for the price and easy to clean."],
      ["Cat approved", "{cat} inspected it suspiciously for an hour and now uses it every day. Very happy."],
      ["Better than expected", "Feels more solid than I expected at this price. Has held up well for months."],
    ],
    good: [
      ["Good, a bit smaller than I thought", "Nice quality. It's a little smaller than I imagined, so check the measurements."],
      ["Nice", "Good product. Instructions could be clearer, but it took five minutes to work out."],
    ],
    mixed: [
      ["Okay for the price", "Does what it should, but the finish is a little rough in places."],
    ],
    poor: [
      ["Not durable", "Started to wear out after a few weeks of use. Expected it to last longer."],
    ],
  },
  toys: {
    great: [
      ["Hours of fun", "{cat} plays with this every single day. It's the first toy she drags out when she wants attention."],
      ["Kitten zoomies solved", "Our kitten burns off all her evening energy with this. Bedtime is much calmer now."],
      ["Lazy cat got moving", "{cat} is 9 and usually ignores toys. This one gets him chasing like a kitten."],
      ["Holds up well", "Survived months of {cat} attacking it. Still in one piece."],
    ],
    good: [
      ["Fun, wears out", "{cat} loves it. It's showing some wear after a couple of months, but that's fair for a toy that gets used this much."],
      ["Good toy", "Good fun for short play sessions. She loses interest if I leave it out all the time, so I rotate it."],
    ],
    mixed: [
      ["Interest lasted a week", "Big hit for the first week, then {cat} went back to playing with the box it came in."],
    ],
    poor: [
      ["Fell apart", "Came apart on the second day. Had to throw it away so {cat} wouldn't swallow the pieces."],
    ],
  },
  pharmacy: {
    great: [
      ["Works as described", "Used it as directed and it did exactly what it should. {cat} didn't fuss much, which is a win."],
      ["Easy to give", "Much easier than I expected. Following the label instructions was simple, and {cat} was back to normal quickly."],
      ["Vet recommended, glad we got it", "Our vet suggested this and it's been effective. Fast delivery too."],
    ],
    good: [
      ["Effective", "Works well. {cat} isn't a fan of being handled for it, but that's not the product's fault."],
      ["Good, a bit pricey", "Does the job. It's not cheap, but it's cheaper here than at our clinic."],
    ],
    mixed: [
      ["Takes some getting used to", "It worked, but giving it to {cat} was a two-person job. Read the instructions twice before you start."],
    ],
    poor: [
      ["Didn't seem to help", "Didn't see much difference for {cat}. Ended up talking to our vet about other options."],
    ],
  },
};

const catNames = [
  "Luna", "Oliver", "Milo", "Bella", "Leo", "Nala", "Simba", "Cleo", "Jasper", "Pepper", "Mochi", "Ziggy",
  "Biscuit", "Hazel", "Tofu", "Olive", "Mango", "Smokey", "Willow", "Pumpkin",
];

const groupOf = (p: ProductData): keyof typeof T => {
  if (p.category === "toys") return "toys";
  if (p.category === "pharmacy") return "pharmacy";
  if (p.category === "litter") return p.subtype === "Litter" || p.litter ? "litter" : "supplies";
  if (p.isVetDiet || p.foodType === "vet-diet") return "vetDiet";
  if (p.foodType === "treats") return "treats";
  if (p.foodType === "wet") return "wet";
  if (p.foodType === "dry" || p.foodType === "trial") return "dry";
  return "topper";
};

// Small deterministic PRNG seeded from a string, so every seed run matches.
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

export type SampleReview = {
  product: string; // products.slug
  reviewer: string; // users.email
  authorName: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  createdAt: Date;
};

// Latest sample review date; older ones spread back over about 18 months.
const NEWEST = Date.UTC(2026, 11, 20);
const DAY = 86_400_000;

export function sampleReviews(products: ProductData[]): SampleReview[] {
  const out: SampleReview[] = [];
  for (const p of products) {
    const r = rng(p.slug);
    const templates = T[groupOf(p)];
    const count = 2 + Math.floor(r() * 5); // 2 to 6
    const used = new Set<number>();
    const usedLines = new Set<string>();
    for (let i = 0; i < count; i++) {
      let who = Math.floor(r() * reviewers.length);
      while (used.has(who)) who = (who + 1) % reviewers.length;
      used.add(who);

      const roll = r();
      const rating = roll < 0.55 ? 5 : roll < 0.8 ? 4 : roll < 0.9 ? 3 : roll < 0.95 ? 2 : 1;
      const pool = rating === 5 ? templates.great : rating === 4 ? templates.good : rating === 3 ? templates.mixed : templates.poor;
      let pick = Math.floor(r() * pool.length);
      for (let k = 0; k < pool.length && usedLines.has(pool[pick][0]); k++) pick = (pick + 1) % pool.length;
      usedLines.add(pool[pick][0]);
      const [title, body] = pool[pick];
      const cat = catNames[Math.floor(r() * catNames.length)];

      out.push({
        product: p.slug,
        reviewer: reviewers[who].email,
        authorName: reviewers[who].authorName,
        rating,
        title,
        body: body.replaceAll("{cat}", cat),
        verifiedPurchase: r() < 0.8,
        createdAt: new Date(NEWEST - Math.floor(r() * 540) * DAY - Math.floor(r() * DAY)),
      });
    }
  }
  return out;
}
