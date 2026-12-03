// Tile lists and partner links mirror the live Kipita app (kipita.com) and the Android repo.
export const placeTiles = {
  Restaurants: ["American","Bakery","Bar","Barbecue","Brazilian","Breakfast","Brunch","Cafe","Caribbean","Chinese","Coffee Shop","Cuban","English","Fast Food","French","Greek","Hamburger","Ice Cream Shop","Indian","Indonesian","Italian","Japanese","Korean","Lebanese","Meal Delivery","Meal Takeaway","Mediterranean","Mexican","Middle Eastern","Pizza","Ramen","Seafood","Spanish","Steak House","Sushi","Thai","Turkish","Vegan","Vegetarian","Vietnamese"],
  Entertainment: ["Amusement Park","Bowling Alley","Amusement Center","Aquarium","Banquet Hall","Casino","Community Center","Cultural Center","Golf Courses","Hiking Area","Historical Landmark","Marina","Movie Theater","National Park","Night Club","Park","Tourist Attraction","Visitor Center","Zoo"],
  Shopping: ["Book Store","Clothing Store","Autoparts","Bicycle","Cell Phone","Convenience","Department","Discount","Electronics","Furniture","Gift Shop","Grocery","Hardware","Home Goods","Home Improvement","Jewelry","Liquor","Market","Pet","Shoe","Shopping Mall","Sporting Goods","Supermarket","Wholesaler"],
} as const;
export type PlaceCat = keyof typeof placeTiles;

const notRestaurant = ["Bakery","Bar","Cafe","Coffee Shop","Ice Cream Shop","Meal Delivery","Meal Takeaway"];
const shopSuffix = ["Autoparts","Bicycle","Cell Phone","Convenience","Department","Discount","Electronics","Furniture","Grocery","Hardware","Home Goods","Home Improvement","Jewelry","Liquor","Pet","Shoe","Sporting Goods"];
export function tileQuery(cat: PlaceCat, t: string) {
  if (cat === "Restaurants" && !notRestaurant.includes(t)) return `${t} restaurant`;
  if (cat === "Shopping" && shopSuffix.includes(t)) return `${t} store`;
  return t;
}

const ICON = "https://traversedata.nyc3.cdn.digitaloceanspaces.com/images/icons/";
export const advisoryTiles = [
  { t: "Airport", icon: "mdi_local-airport.png" }, { t: "Police", q: "Police station", icon: "mdi_police-badge.png" },
  { t: "Hospital", icon: "mdi_hospital-box.png" }, { t: "Gas Stations", icon: "mdi_solar_gas-station.png" },
  { t: "ATM", icon: "mdi_atm.png" }, { t: "Train Stations", icon: "mdi-train_station.png" },
  { t: "Parking", icon: "mdi_car-parking-16.png" }, { t: "EV Charging", q: "EV charging station", icon: "mdi_ev-charging.png" },
  { t: "Dog Park", icon: "mdi_dog-park.png" }, { t: "Museums", icon: "mdi_museums.png" },
  { t: "Parks", icon: "mdi-parks.png" }, { t: "Post Office", icon: "mdi_post_office.png" },
  { t: "Hotels", icon: "mdi-hotel-new.png" }, { t: "Lodging", icon: "mdi-lodging-new.png" },
  { t: "Bed & Breakfast", icon: "mdi-bed-and-breakfast.png" }, { t: "Theater", icon: "mdi_theater.png" },
  { t: "Tourist attractions", icon: "mdi_attractions.png" }, { t: "University", icon: "mdi_university.png" },
].map((a) => ({ ...a, q: a.q ?? a.t, icon: ICON + a.icon }));

// Book Travel tiles. Car rental, airport transfer and bike (Mile Hopper) use the Android repo's
// savetraveldeals.com links; the rest come from the live app's affiliate list.
export const travelTiles = [
  { t: "FLIGHTS", url: "https://expedia.com/affiliate/eA2cKky" },
  { t: "HOTEL", url: "https://www.hotels.com/affiliate/RrZ7bmg" },
  { t: "AIRPORT TRANSFER", url: "https://savetraveldeals.com/airport-transfers/" },
  { t: "CAR RENTAL", url: "https://savetraveldeals.com/car-rental-app/" },
  { t: "MILE HOPPER", url: "https://savetraveldeals.com/bike-rental-app/" },
  { t: "UBER", url: "https://www.uber.com/" },
  { t: "EGENCIA", url: "https://egencia.com/login" },
  { t: "CONCUR SOLUTIONS", url: "https://concursolutions.com" },
  { t: "FLIGHT STATUS", url: "https://www.flightaware.com/" },
  { t: "Cruise", url: "https://expedia.com/affiliate/eA2cKky" },
  { t: "BTCMap", url: "https://btcmap.org/" },
];

const AFF = "https://traversedata.nyc3.cdn.digitaloceanspaces.com/images/affiliate/";
export const perks = [
  { name: "Kinesis", image: AFF + "kinesis.webp", link: "https://kms.kinesis.money/signup/KM00083150",
    description: "Kinesis Money lets you save, spend, and earn real gold and silver like cash, with no storage fees. It's a secure way to protect your money from inflation while earning passive income and using a debit card worldwide." },
  { name: "Swan", image: AFF + "swan.webp", link: "https://www.swanbitcoin.com/kipita/",
    description: "Swan is the USA's #1 Bitcoin wealth platform for families and businesses offering instant and recurring buys with free withdrawals, IRAs, services for businesses and high-net-worth individuals, assisted self-custody, and more. Start today and get $10 of free Bitcoin." },
  { name: "Fold", image: AFF + "fold.webp", link: "https://use.foldapp.com/r/MAJL4MYU",
    description: "Fold lets you earn Bitcoin rewards every time you spend with their debit card. It's an easy way to start stacking Bitcoin while making everyday purchases." },
  { name: "Upside", image: AFF + "upside.webp", link: "https://upside.app.link/PHIL3853",
    description: "Upside gives you cash back on gas, groceries, and restaurants just by checking in or scanning your receipt. It's a simple way to save money on everyday purchases without changing how you shop." },
];

export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
// Advisory levels: 0 normal caution, 1 increased caution, 2 reconsider travel, 3 do not travel.
export const levels = ["Exercise normal caution", "Exercise increased caution", "Reconsider travel", "Do not travel"];
export const levelTone = ["bg-w-success", "bg-w-warning", "bg-w-accent", "bg-w-danger"];
export type Advisory = { code: string; flag: string; name: string; level: 0 | 1 | 2 | 3; health: string; crime: string };
export const advisories: Advisory[] = [
  ["US","🇺🇸","United States",0,"Low","Moderate"],["CA","🇨🇦","Canada",0,"Low","Low"],["GB","🇬🇧","United Kingdom",1,"Low","Moderate"],
  ["IE","🇮🇪","Ireland",0,"Low","Low"],["FR","🇫🇷","France",1,"Low","Moderate"],["DE","🇩🇪","Germany",1,"Low","Low"],
  ["ES","🇪🇸","Spain",1,"Low","Moderate"],["PT","🇵🇹","Portugal",0,"Low","Low"],["IT","🇮🇹","Italy",1,"Low","Moderate"],
  ["NL","🇳🇱","Netherlands",1,"Low","Low"],["CH","🇨🇭","Switzerland",0,"Low","Low"],["GR","🇬🇷","Greece",0,"Low","Low"],
  ["JP","🇯🇵","Japan",0,"Low","Low"],["KR","🇰🇷","South Korea",0,"Low","Low"],["SG","🇸🇬","Singapore",0,"Low","Low"],
  ["TH","🇹🇭","Thailand",0,"Moderate","Moderate"],["VN","🇻🇳","Vietnam",0,"Moderate","Low"],["ID","🇮🇩","Indonesia",1,"Moderate","Moderate"],
  ["IN","🇮🇳","India",1,"Moderate","Moderate"],["CN","🇨🇳","China",2,"Moderate","Low"],["AU","🇦🇺","Australia",0,"Low","Low"],
  ["NZ","🇳🇿","New Zealand",0,"Low","Low"],["AE","🇦🇪","United Arab Emirates",0,"Low","Low"],["TR","🇹🇷","Turkey",1,"Low","Moderate"],
  ["EG","🇪🇬","Egypt",2,"Moderate","Moderate"],["MA","🇲🇦","Morocco",0,"Moderate","Moderate"],["ZA","🇿🇦","South Africa",1,"Moderate","High"],
  ["KE","🇰🇪","Kenya",1,"Moderate","High"],["MX","🇲🇽","Mexico",1,"Moderate","High"],["CR","🇨🇷","Costa Rica",1,"Low","Moderate"],
  ["CU","🇨🇺","Cuba",1,"Moderate","Moderate"],["DO","🇩🇴","Dominican Republic",1,"Moderate","Moderate"],["JM","🇯🇲","Jamaica",2,"Moderate","High"],
  ["BR","🇧🇷","Brazil",1,"Moderate","High"],["AR","🇦🇷","Argentina",0,"Low","Moderate"],["CL","🇨🇱","Chile",1,"Low","Moderate"],
  ["PE","🇵🇪","Peru",1,"Moderate","Moderate"],["CO","🇨🇴","Colombia",2,"Moderate","High"],["VE","🇻🇪","Venezuela",3,"High","High"],
  ["UA","🇺🇦","Ukraine",3,"Moderate","High"],["RU","🇷🇺","Russia",3,"Moderate","Moderate"],["IL","🇮🇱","Israel",2,"Low","Moderate"],
].map(([code, flag, name, level, health, crime]) => ({ code, flag, name, level, health, crime }) as Advisory);
// Render provider HTML as inert text, preserving paragraphs without trusting markup.
// DOMParser is browser-only; call this from the mounted report view, not server code.
export function advisoryParagraphs(html: string): string[] {
  const document = new DOMParser().parseFromString(html, "text/html");
  document.querySelectorAll("script, style, iframe, object, embed, svg, math").forEach((element) => element.remove());
  document.querySelectorAll("p, div, li, h1, h2, h3, h4, h5, h6, br, tr").forEach((element) => element.append("\n"));
  return (document.body.textContent ?? "").split("\n").map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
}