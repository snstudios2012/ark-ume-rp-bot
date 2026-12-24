# Rolls and Pools

> Source: `docs/drafts/RP bot.txt` (lines 43–83)

```text
------------ONBOARDING 
2. Upon entering for first time, it will ask to input difficulty value as used in-game. And a choice to accept a starter kit. 
3. After starter kit accepted or denied, a starter draft of tame license will be rolled.
4. There will be license roll button which can be used once to pick licenses for tames and chibis.

-------------STARTER KIT
Starter kit will contain a random map based on list to start with, a random tame based on list, and spawn code for set of tools, weapons and armor. The starter tame will immediately added to owned license and spawn code will be generated.

User will have choice whether to accept starter kit or not. If they deny, the kit is gone forever. If they accept then they get following  - 
Choice for Random map selection or pick one to start on - choices are The Island, Scorched Earth, Aberration, Extinction, Genesis Part 1, and Genesis Part 2, and Ragnarok 
Armor - flak set 
Tools - Metal Pickaxe, Metal Hatchet, Spyglass
Weapons - Sword, Crossbow, 100 tranq arrows
All tools, armor set and weapons will follow calculated Quality which will be based on the difficulty value set by user.

Starter tames (one license and spawn code randomly given)

If starter map is Aberration or Genesis Part 1 - Stegosaurus, Baryonix, Direbear, Reaper, Basilisk, Bloodstalker
Otherwise 
Stegosaurus, Baryonix, Direbear, Reaper, Tapejara, Phoenix, Mantis, Basilisk, Gasbags, Bloodstalker, Maewing, Argentavis.
Level of starter tame will be difficulty value*25 
Starter tame spawn codes need to follow the format for Ark UME as given in dododex. 
The starterKit.json have all the stuff mentioned here. 

Finally the starter kit is shown which will display map, starter tame along with level and starter item names.
Seperate buttons to copy spawn code of starter tame and starter items.
Spawn code not to be shown directly on screen but can only be copied to clipboard.
A player reroll starter kit for max of 3 times in a particular save.
Question : How can we make start kit future proof by not hardcoding anything?


-----------Starter Draft Roll
After starter Kit, a free draft roll will be given. The player can pick any 5 licenses from the shown 25 license options. The licenses for the tames will be taken from tameDB.json and will be based on stage....Early will have more chance of showing up while midgame and endgame will have lower chance.
The selected tames will have the license unlocked.
Here also we can implement the logic for the toggle button for roster feeding. 

-------------LICENSE DRAFT ROLL
There will be daily License draft rolls for tames and chibis.
Everyday the player will get a free roll. This roll will show 5 license each for tames and chibis, and 2 tame and 2 chibis can be picked by player from this. 
For these 5 Tames/Chibis, 4 will be unique for players and 1 tame and 1 chibi will be same for everyone and it will be called featured Tame/Chibi.
If duplicate license is picked it will be auto-shattered to give Primal Essence.
```
