export const collections = {
  all: 'All',
  landscapes: 'Travel',
  street: 'Street',
  portraits: 'Portraits',
  abstract: 'Abstract',
};

export type Collection = keyof typeof collections;

function photo(category: Exclude<Collection, 'all'>, path: string, width: number, height: number, alt: string, location: string) {
  return { category, src: '/images/' + path, width, height, alt, location };
}

export type GalleryPhoto = ReturnType<typeof photo>;

const photos = {
  road: photo('landscapes', 'gallery/landscapes/3.jpg', 2048, 1152, 'A woman in a sun hat on an empty road between golden hills', 'Idaho, USA'),
  neon: photo('street', 'gallery/street/cover.jpg', 2048, 1365, 'A silhouette passes a glowing red storefront', 'Melbourne, Australia'),
  lake: photo('landscapes', 'portfolio/01.jpg', 2000, 1334, 'A lit boathouse below dark mountains reflected in the lake', 'Red Fish Lake, Idaho, USA'),
  reflection: photo('street', 'blog/street-example.jpg', 1200, 1422, 'City traffic and a café overlap in a window reflection', 'Melbourne, Australia'),
  kitchen: photo('portraits', 'gallery/portraits/6.jpg', 1365, 2048, 'A woman in profile beside a bright kitchen window', 'Eagle, Idaho, USA'),
  canyon: photo('landscapes', 'journey/canyon.jpg', 1904, 2880, 'A hiker on the rim catches the last light above a winding river', 'Grand Canyon, Arizona, USA'),
  passenger: photo('portraits', 'journey/passenger.jpg', 2880, 1922, 'A sliver of sunlight outlines a passenger in a dark car', 'Idaho, USA'),
  diner: photo('street', 'journey/diner.jpg', 1083, 759, 'A solitary diner sits in a room of sunlit wood and empty chairs', 'Montana, USA'),
  departures: photo('street', 'journey/departures.jpg', 1815, 2738, 'A traveler pulls a suitcase past a plane at the gate', 'Boise, Idaho, USA'),
  rain: photo('street', 'journey/rain.jpg', 1920, 2880, 'A dark figure crosses a wall of rippling glass', 'Melbourne, Australia'),
  shutter: photo('street', 'journey/shutter.jpg', 1920, 2880, 'Two pedestrians with bags pass an orange shutter', 'Melbourne, Australia'),
  counter: photo('street', 'journey/counter.jpg', 2880, 1920, 'A lone figure at an illuminated market counter', 'Melbourne, Australia'),
  alley: photo('street', 'journey/alley.jpg', 1920, 2880, 'A figure at the far end of an alley washed in blue light', 'Melbourne, Australia'),
  gold: photo('street', 'journey/gold.jpg', 2880, 1919, 'Low sunlight catches a face and gold lettering on a window', 'Melbourne, Australia'),
  booth: photo('portraits', 'journey/booth.jpg', 1924, 2880, 'A seated figure in a narrow pool of light', 'Tamarack, Idaho, USA'),
  snow: photo('portraits', 'journey/snow.jpg', 2160, 2880, 'A child watches the snow from a deep window recess', 'Sun Valley, Idaho, USA'),
  wading: photo('landscapes', 'journey/wading.jpg', 2160, 2880, 'A tiny figure in red wades into a mountain lake', 'Red Fish Lake, Idaho, USA'),
  shore: photo('landscapes', 'journey/shore.jpg', 2048, 2048, 'Figures on the beach below the Golden Gate Bridge in mist', 'San Francisco, California, USA'),
  seawall: photo('landscapes', 'journey/seawall.jpg', 2160, 2880, 'A woman walks through sunlight between two trees beside the sea', 'Trieste, Italy'),
  mirror: photo('abstract', 'journey/mirror.jpg', 2880, 1920, 'The setting sun reflected in a car mirror', 'Idaho, USA'),
};

export const featured = [photos.road, photos.neon, photos.lake];

// Each line is a spread. The same order carries through to the lightbox.
const spreads: Record<Collection, (keyof typeof photos)[][]> = {
  all: [
    ['road', 'canyon'],
    ['passenger', 'diner'],
    ['departures', 'rain', 'reflection'],
    ['shutter', 'neon'],
    ['counter', 'alley', 'gold'],
    ['booth', 'kitchen', 'snow'],
    ['lake', 'wading'],
    ['shore', 'seawall', 'mirror'],
  ],
  landscapes: [['road', 'canyon'], ['lake', 'wading'], ['shore', 'seawall']],
  street: [['departures', 'rain', 'reflection'], ['shutter', 'neon'], ['counter', 'alley'], ['gold', 'diner']],
  portraits: [['passenger', 'kitchen'], ['booth', 'snow']],
  abstract: [['rain', 'mirror']],
};

export function getSpreads(collection: Collection) {
  return spreads[collection].map(row => row.map(key => photos[key]));
}
