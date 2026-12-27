/**
 * The words of nicknames: 256 of each kind, with at most 10 letters, so that one random byte chooses a word. A person has to
 * read both lists before a release, because no combination may be insulting.
 */
const split = (words: string): readonly string[] => words.trim().split(/\s+/);

export const ADJECTIVES = split(`
  Almond Alpine Amber Apricot Arctic Artful Astral Autumn Azure Balmy Bold Bouncy Braided Brave Breezy Bright
  Bronze Bubbly Cabled Calm Caramel Cashmere Charming Checkered Cheery Chestnut Chirpy Cinnamon Classic Clever
  Cloudy Coastal Cobalt Cocoa Compact Copper Coral Corduroy Cosmic Cotton Cozy Crafty Creamy Crimson Crystal
  Curious Curly Dainty Dancing Dapper Dappled Daring Dashing Denim Dewy Dotted Downy Dreamy Drifting Drowsy
  Earnest Elegant Emerald Evening Exploring Fabled Famous Fearless Feathery Felted Ferny Festive Flannel
  Fleecy Floating Fluffy Frisky Frosty Fuzzy Gallant Garden Gentle Giggly Ginger Glassy Gleaming Gliding
  Glittery Glossy Glowing Golden Graceful Handy Happy Harbor Hardy Hazel Honest Honey Hopping Humble Humming
  Icy Indigo Inventive Island Ivory Jade Jaunty Jolly Joyful Kindly Knitted Lavender Leafy Leaping Lemon Lilac
  Linen Lively Looped Lovely Loyal Lucky Lunar Magenta Magic Maple Marbled Mauve Meadow Mellow Melodic Merino
  Merry Mighty Mini Minty Misty Modest Mohair Moonlit Morning Mossy Musical Mystic Neat Nimble Noble Nordic
  Nutmeg Olive Orbital Orchard Painted Paisley Patient Patterned Peaceful Peachy Pearly Pebbly Peppy Perky
  Placid Plaid Playful Plucky Plum Polished Polite Quick Quiet Quilted Quirky Radiant Rainy Rambling Rhythmic
  Ribbed River Roaming Rosy Rounded Ruby Rustic Sailing Scarlet Seaside Serene Shimmery Shiny Silky Silver
  Singing Skipping Sleepy Snoozy Snowy Snug Soaring Soft Solar Sparkling Sparkly Speckled Speedy Spiral
  Spirited Spotted Spring Springy Starry Steady Stellar Stitched Striped Sturdy Summer Sunlit Sunny Sunrise
  Sunset Swift Swirly Teal Tender Threaded Tidy Tiny Toasty Toffee Tropical Trusty Tufted Twilight Twinkling
  Twisted Valiant Vanilla Velvet Vintage Violet Walnut Wandering Warm Wavy Whimsical Winter Wise Witty
  Woodland Woolly Woven Zesty Zippy
`);

export const NOUNS = split(`
  Acorn Alpaca Anchor Apron Aspen Badger Baker Banjo Beacon Beanie Beaver Beetle Beetroot Bilby Birch Biscuit
  Bison Blanket Blossom Bluebell Bobbin Bonnet Boulder Breeze Brook Brownie Budgie Bumblebee Bunny Butterfly
  Button Cabin Canary Candle Canoe Canyon Cardigan Carrot Cedar Chipmunk Clover Cocoon Comet Compass Cookie
  Cottage Crane Cricket Crocus Crumpet Cupcake Cushion Daisy Deer Dolphin Dormouse Dove Dragonfly Drum
  Duckling Dumpling Eagle Elk Ermine Falcon Fawn Fern Ferret Fiddle Finch Firefly Flamingo Foal Fox Fringe
  Frog Galaxy Gecko Glacier Glove Goat Gosling Guppy Hamster Hare Hawk Hazelnut Hedgehog Heron Honeybee
  Iceberg Icicle Igloo Iguana Jellyfish Juniper Kayak Kestrel Kettle Kite Kitten Koala Ladybug Lamb Lantern
  Lemur Lighthouse Llama Lobster Lynx Macaw Magpie Manatee Mantis Maple Marble Marigold Marmot Marten Marzipan
  Meadow Meerkat Meteor Minnow Mitten Mongoose Moose Moth Muffin Mug Mushroom Narwhal Nautilus Nebula Needle
  Newt Noodle Nougat Octopus Orca Osprey Otter Owl Oyster Paddle Pancake Panda Parrot Parsnip Partridge Patch
  Peacock Pebble Pelican Penguin Pepper Petal Pheasant Piccolo Pigeon Pillow Pilot Pinecone Pirate Planet
  Pompom Poncho Pony Poppy Potato Praline Pretzel Pudding Puddle Puffin Pumpkin Puppet Puppy Quail Quilt
  Quokka Rabbit Radish Rainbow Raindrop Raven Reindeer Ribbon Robin Rocket Sailboat Sailor Salmon Sapling
  Scarf Scone Seahorse Seal Seam Shawl Shrimp Skein Slipper Snail Snowball Snowflake Sock Sparrow Spool Spruce
  Squirrel Starfish Starling Stitch Stoat Stork Sunflower Swallow Swan Sweater Tadpole Tassel Teacup Teapot
  Teddy Thimble Thistle Toad Toggle Tomato Tortoise Toucan Trout Truffle Trumpet Tulip Turnip Turtle Ukulele
  Urchin Valley Waffle Walnut Walrus Weaver Whistle Willow Windmill Wizard Wombat Wren Yak Yarn Yoyo Zephyr
  Zipper
`);
