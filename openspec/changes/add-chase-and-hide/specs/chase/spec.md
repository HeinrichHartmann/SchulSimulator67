# Spec Delta

## Purpose

Defines the friendly chase that follows forbidden behaviour: how it starts, how the chaser moves and follows through rooms, what the player sees, and how it ends without punishment.

## ADDED Requirements

### Requirement: Leaving class without permission starts a chase
The game SHALL start a chase by Frau Zahl when the player walks through the door of "Klassenzimmer Mathe" without having received permission. It MUST NOT open a dialogue box to announce the chase, so the player can keep running.

#### Scenario: Leaving without permission
- **WHEN** the player walks out of the classroom door without permission
- **THEN** the player arrives in the Eingangshalle and the chase is shown as active
- **AND** Frau Zahl comes through the same door after the configured start delay
- **AND** a German speech bubble such as "Halt! Wo willst du denn hin?" appears without stopping the player

#### Scenario: Leaving with permission
- **WHEN** the player walks out of the classroom door after Frau Zahl gave permission
- **THEN** no chase starts

#### Scenario: A chase is already running
- **WHEN** a trigger condition is met while a chase is active
- **THEN** the running chase continues unchanged

### Requirement: Chaser walks directly and simply
The chaser SHALL move tile by tile towards the player along the axis with the greater distance. If that way is blocked she SHALL try to step sideways. She MUST NOT walk through solid tiles, other characters or exits, and MUST NOT plan a route around obstacles.

#### Scenario: Free path
- **WHEN** no obstacle lies between the chaser and the player
- **THEN** each step of the chaser reduces her distance to the player

#### Scenario: Obstacle in the way
- **WHEN** a table blocks the chaser's direct step
- **THEN** she steps sideways if a side is free, and otherwise stands still
- **AND** she never enters the table's tile

### Requirement: Player can outrun the chaser
With the delivered settings, the chaser SHALL be slightly slower than a player who keeps walking.

#### Scenario: Running in a straight line
- **WHEN** the player walks steadily away from the chaser along a free path
- **THEN** the distance between them does not shrink

### Requirement: Chase is always visible
While a chase is active, the HUD SHALL show the chaser's name and a meter. The meter SHALL be full while the chaser is following and SHALL drain while she is losing the player. The chaser SHALL carry a clear, friendly visual marker.

#### Scenario: Being followed
- **WHEN** Frau Zahl is following the player
- **THEN** the HUD shows "Frau Zahl verfolgt dich!" with a full meter
- **AND** Frau Zahl is marked so that she stands out from other characters

#### Scenario: Small phone screen
- **WHEN** a chase is active on a portrait phone
- **THEN** the chase display does not cover the D-pad, action button, backpack or star counter

#### Scenario: Chase ends
- **WHEN** a chase ends for any reason
- **THEN** the chase display disappears and the mission tracker is visible again

### Requirement: Being caught has only a friendly consequence
The player SHALL be caught when the chaser steps onto the player's tile or the player steps onto hers. A teacher SHALL then give a humorous German speech that the player clicks through. The screen then fades to black and the player is back in the classroom.

#### Scenario: Caught by Frau Zahl
- **WHEN** Frau Zahl reaches the player
- **THEN** all movement stops and her speech opens in the dialogue box
- **AND** after the last line the screen fades to black
- **AND** the player stands in "Klassenzimmer Mathe", the chase is over and Frau Zahl is at her usual place

#### Scenario: Nothing is lost
- **WHEN** the player has been caught and is back in the classroom
- **THEN** flags, items, stars and mission progress are the same as before the capture

### Requirement: Chaser follows through doors
When the player leaves a room in which the chaser is present, she SHALL arrive through the same door after a delay. The delay SHALL grow with her distance from the door and stay between a configured minimum and maximum. The old room MUST NOT be simulated further.

#### Scenario: Chaser was close
- **WHEN** the player leaves with the chaser right behind
- **THEN** she arrives in the new room after the minimum delay

#### Scenario: Chaser was far away
- **WHEN** the player leaves with the chaser on the other side of the room
- **THEN** she arrives later than if she had been close, but no later than the maximum delay

#### Scenario: Waiting at the door
- **WHEN** the chaser arrives while the player stands at the arrival door
- **THEN** she appears on a free tile next to the player
- **AND** she cannot catch the player until the configured grace time has passed

### Requirement: Two rooms of lead shake off the chaser
If the player leaves a room for a third room before the chaser has arrived, she SHALL lose the trail, wait in the room she was heading for, and give up after the configured time.

#### Scenario: Escape through two rooms
- **WHEN** the player goes from room A to room B and on to room C before the chaser arrives in B
- **THEN** the chaser does not appear in C and the meter drains
- **AND** when the give-up time has passed the chase ends and an "Entwischt!" message appears

#### Scenario: Running back into the waiting chaser
- **WHEN** the player returns to room B before the give-up time has passed
- **THEN** the chaser is there and the chase continues with a full meter

#### Scenario: Turning back through the same door
- **WHEN** the player goes from room A to room B and back to A before the chaser arrives in B
- **THEN** she is not shaken off and arrives in A after the minimum delay

### Requirement: Returning to class ends the chase
The chase SHALL end peacefully when the player walks back into the classroom.

#### Scenario: Going back voluntarily
- **WHEN** the player enters "Klassenzimmer Mathe" during the chase
- **THEN** the chase ends without the capture speech or fade to black
- **AND** Frau Zahl is at her usual place and makes a short friendly remark

### Requirement: Finished Eispalast is a safe place
Safe places SHALL be listed in the content data, each with a short German message. Entering one SHALL end the chase at once as an escape. The chaser MUST NOT follow inside, and the chase MUST NOT resume when the player leaves the safe place.

#### Scenario: Reaching the finished palace
- **WHEN** the player enters the finished Eispalast during a chase
- **THEN** the chase ends as a success and a message such as "Geschafft! Im Eispalast bist du sicher." appears
- **AND** no chaser waits outside when the player comes back out

#### Scenario: Palace not finished
- **WHEN** the player reaches the building site before the palace is finished
- **THEN** the chase continues

### Requirement: Permission counts for one exit
Permission from Frau Zahl SHALL allow leaving the classroom once. She SHALL say so when giving it, and SHALL remind the player on returning. Mission progress MUST NOT be affected.

#### Scenario: Leaving again without asking
- **WHEN** the player returns to the classroom after a permitted trip and leaves again without asking
- **THEN** a chase starts

#### Scenario: Asking again
- **WHEN** the player talks to Frau Zahl again before leaving
- **THEN** no chase starts

### Requirement: Chaser exists only once
During a chase the chasing character MUST NOT also appear at her usual place. After the chase she SHALL be back there and can be spoken to.

#### Scenario: After an escape
- **WHEN** the player has escaped and later enters the classroom
- **THEN** Frau Zahl stands at her usual place and offers her normal conversation

### Requirement: Chase pauses with the world
Chase movement and all chase timers SHALL stop while a dialogue, the backpack, a minigame or a room transition is open.

#### Scenario: Opening the backpack
- **WHEN** the player opens the backpack during a chase and closes it later
- **THEN** the chaser and all remaining times are unchanged from the moment it was opened

### Requirement: Chase content and tuning are data
Trigger, chaser, texts, safe room, return position, speeds, delays and durations SHALL be defined in content data and be changeable without changing program code.

#### Scenario: Tuning the speed
- **WHEN** the chaser's step time is changed in the content data and the game is reloaded
- **THEN** she moves at the new speed

### Requirement: Chase is testable as text
The development build SHALL show the chase in its text output and offer commands to start, position, freeze and advance it, so tests do not depend on real time. These tools MUST NOT be part of the production build.

#### Scenario: Deterministic probe
- **WHEN** a test freezes a chase and advances it by a given number of milliseconds
- **THEN** repeated runs from the same setup give the same chaser position and chase state

#### Scenario: Clean setup
- **WHEN** a test sets up a new situation while a chase is active
- **THEN** the previous chase no longer has any effect
