# Cards and Redemption

> Source: `docs/drafts/Cards-Redemption draft.txt` (lines 1–251, excluding Recolor section extracted in `08-recolor.md`, also preserved here for verbatim completeness)

```text
----------CARDS----------
TYPES
There will be three type of cards. 
1. Normal Card - To give a direct spawn code upon redemption or require user inputs for certain cards like recolor Card.
2. Draw Card - It gives one spawn code for the item picked from a pool of items. That pool will depend on card reward category. And it will spawn as blueprint if the card is blueprint draw card otherwise spawn as item.
3. Selector Card - Player can select an item from a pool of items to get its spawn code. Again the pool will be decided based on reward category. Spawn blueprint if card is blueprint selector card otherwise spawn as item.

When the card name don't have word like Selector or Draw then those should be treated as Normal Card. 
Cards details will only show card picture (may be in future which will be stored in external repo assets/custom_images/), Reward Category, Reward Quantity and redeem button which will copy spawn code to clipboard and also send the code to code vault. 

ACQUISITION
Cards can be acquired by completing pursuits or buying from shops with the Evo Coins or Primal Essence

REDEMPTION
Cards can be redeemed to get rewards as mentioned in reward library with some cards being special usage which take user input. Upon redemption of a card that card will get consumed from the player's inventory, There will be no limit on number of any type of card a player can hold in inventory.
The quality of items spawn codes will be based on difficulty value set by player. Quality will follow strict formula = log base e (square of difficulty value ) 
Different card categories will have different reward pools.

For all the cards spawn code won't be shown but button will be available after card is redeemed to copy code to clipboard. Once that button is tapped, the code will goto code vault.

REWARDS POOL
Normal cards will have one item per category while selector and draw cards will have multiple items in pool. 
All cards will look for pool in Reward Category Column of rewardLibrary which is same as in Reward Category Column of cardDB with few exceptions as follows 
Recolor Card have Reward category as Recolor in cardDB which means colorDB.json is the pool.
Tame License card (Draw or Selector) have reward category as Tames in cardDB, which means tameDB.json is the pool
Chibi License card (Draw or Selector) have reward category as Chibi in cardDB, which means chibiDB.json is the pool
Based on above mentioned criteria some cards have single item in pool, while others have multiple.


REDEMPTION 
- Resource Cards 
Primitive Resource Card
Ramshackle Resource Card
Apprentice Resource Card
Journeyman Resource Card
Mastercraft Resource Card
Ascendant Resource Card

It will show the Resource names in the card along with quantity and a button to copy code to clipboard. 



Recolor Card 
It will give players two choices. First to select the color region from dropdown menu and second gives color names along with the color box next to it to show actual colors.
Color ids, hex code and color names are mentioned in colorDB
colorDB.json snippet
 {
    "ark_color_id": 1,
    "color_name": "Red",
    "hex_code": "#FF0000"
  },


Cryopod Card 
Gives 5 Cryopods

Mutagen Card 
Gives 50 Mutagen 

Mutated Egg Card 
Gives command to get mutated egg with 1 mutation

Tame Effectiveness Reset Card 
Gives command to reset tame Effectiveness 

Kibble Selector Card 
It will give user choice to pick a kibble

Kibble Draw Card 
It will randomly draw a kibble

Tribute Item Selector Card
It will allow user to pick one of the tribute item.

Tribute Item Draw Card
It randomly gives a tribute item to player from the tribute items list having same category as in card.

Blueprint Selector Card
Gives player a choice to pick a blueprint from the dropdown list which are from Blueprint reward category. rewardsLibrary have Reward Category as Blueprint which will also include the saddles as saddles comes under dual category Blueprint/Saddles, Can first let the player select the reward type among the blueprint category items and then show list from those  reward type.

Blueprint Draw Card
Randomly draws a blueprint from Blueprint reward category.

Saddle Selector Card
Allow user to select one saddle item from saddle category.

Saddle Draw Card
Randomly draw a saddle item

Skin Draw Card
Randomly draw a skin item

Skin Selector Card
Allow user to select one skin item from a pool 

Boss Teleport Selector Card (Gamma)
Gives user a choice to teleport directly to selected boss of gamma difficulty

Boss Teleport Selector Card (Beta)
Gives user a choice to teleport directly to selected boss of beta difficulty 

Boss Teleport Selector Card (Alpha)
Gives user a choice to teleport directly to selected boss of alpha difficulty 

Mission Bypass Card
Allows user to bypass genesis 1 missions

Hairstyle Selector Card
Gives user choice to pick a hairstyle from given pool
 
Facial Hairstyle Selector Card 
Gives user choice to pick a facial hairstyle from given pool 

Emote Selector Card
Gives user choice to pick a emote from given pool 

Emote Draw Card
Randomly draws an emote from given pool 

Dino Costume Draw Card
Randomly draws a dino costume from given pool 

Tame License Selector Card
Gives user choice to pick a tame license from given pool 

Tame License Draw Card
Randomly draws a tame license from given pool 

Chibi License Selector Card
Gives user choice to pick a chibi license from given pool 

Chibi License Draw Card
Randomly draws a chibi license from given pool 

Insta Growth Card
Gives command to instantly grow baby tame

Insta Imprint Card
Gives command to imprint 100%

Space Crate Selector Card
Gives user a choice to pick space crate from Genesis Part 2 map. Player can pick the color of space Crate from skybox ids
Skybox IDs
0 for white
1 for green
2 for Blue
3 for Purple
4 for Yellow
5 for Red
6 for Cyan
7 for Orange


Insta Level Card
It will ask for two inputs, first being the stat which needs level up which are as follows 
Health, Stamina, Torpidity, Oxygen, Food, Water, Temperature Weight, MeleeDamageMultiplier, SpeedMultiplier, TemperatureFortitude, CraftingSpeedMultiplier
Second input being the actual levels for that stat

Insta Level AOE Card
It will ask for three inputs, first being the stat which needs level up which are as follows 
Health, Stamina, Torpidity, Oxygen, Food, Water, Temperature Weight, MeleeDamageMultiplier, SpeedMultiplier, TemperatureFortitude, CraftingSpeedMultiplier
Second being the range which shown as 500 to 5000 in steps of 500
Third input being the actual levels for that stat


Insta Heal Card
Allows user to use heal all

Time Selector Card
Gives user a clock to pick time from and then gives code for that time via copy button.

Wild Wipe Card
Gives user a command to wipe all wild spawns in a map

Weather Control Card
First it will give users and option to pick map which in mentioned in Type column of rewardLibrary and then show the items belonging to those types only to pick from

Start Horde
It will take horde type and quality as user input
Type - 
CRATE for OSDs
ELEMENT for Element Node
Difficulty  1 to 4

In options it will show OSD and Element Node but in back it will pass the word CRATE or ELEMENT for command generation.
Difficulty being  1 to 4, but on screen it will show colored text to pick from which is Easy (Blue),  Medium (Yellow), Hard (Red), and Legendary (Purple). In back it will pass the number for command generation...1 for easy, 2 for medium, 3 for hard and 4 for legendary.

Teleport To Horde
Direct command via button


SPAWN CODE STITCHING
We can use short paths and append with gfi and other options needed for it to complete the command. We aren't hardcoding any commands
In rewardLibrary column named GFI_Path
If command starts with cheat or summon, it will return directly what's in GFI_Path column of rewardLibrary.
For Blueprint category there should be 1 in last place otherwise 0
Some cards require user inputs which will shown in column for card
In rewardLibrary it should stitch GFI_Path
Quantity quality and blueprint or not along with the word cheat gfi. As a general spawn codes generated.
If the card is Blueprint Selector Card or Blueprint Draw Card it will generate command by stitching different texts like gfi GFI_Path quantity which will be 1 , quality which will be calculated by dedicated engine we use and will use same formula we introduced in starter kit....log base e (Difficulty Value squared) and then 1 in last to make it Blueprint 
Space Crates Selector Card 
It will use GFI_path and add the number corresponding to the color passed by the engine by user input.
Insta Level Card
Use GFI_Path and add stat and level passed by the user input
 Insta level AOE Card same as insta level cards but it also add range between stat and level

Time Selector Card
It will be GFI_Path and add hh:mm:ss from the user input

Start Horde Card
It use GFI_Path a d add type and difficulty number as passed by user input.

All the other cards will have the command generated as 
gfi + GFI_Path + quantity mentioned in Base_Qty column of rewardLibrary + calculated Quality if Yes in Requires Quality? Column of rewardLibrary otherwise 0 + 0 to end with.

Here + or add means these different things will be stitched together to get one text string of command


All cards stored in cardDB

cardDB.json snippet
 {
    "card_name": "Tame License Selector Card",
    "card_type": "Selector",
    "reward_category": "Tames",
    "requires_quality": "NO",
    "requires_user_input": "YES"
  },
																								
rewardsLibrary.json snippet
  {
    "item_name": "Pilgrim Hat Skin",
    "reward_category": "Skin",
    "type": "Skin",
    "gfi_path": "PilgrimHat",
    "base_qty": 1,
    "requires_quality": 0
  },
  {
    "item_name": "Pitchfork Skin",
    "reward_category": "Skin",
    "type": "Skin",
    "gfi_path": "Pitchfork",
    "base_qty": 1,
    "requires_quality": 0
  },
```
