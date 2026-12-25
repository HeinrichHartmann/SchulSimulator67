# Spec Delta

## Purpose

Lets the player slip into marked objects during a chase and wait there safely until the chaser gives up, as a calm and funny alternative to running.

## ADDED Requirements

### Requirement: Marked objects offer hiding during a chase
Hiding places SHALL be marked in the map data. While the player is being followed and faces one, the action SHALL be labelled "Verstecken". Without an active chase the object MUST behave as before.

#### Scenario: Facing a hiding place during a chase
- **WHEN** the player is being followed and faces a marked plant
- **THEN** the action label shows "Verstecken"
- **AND** pressing the action key or button hides the player

#### Scenario: No chase
- **WHEN** the player faces the same plant without an active chase
- **THEN** the action label shows "Untersuchen" and the usual text appears

### Requirement: Hiding needs a little distance
The player SHALL NOT be able to hide while the chaser is within the configured sight distance.

#### Scenario: Chaser too close
- **WHEN** the player tries to hide while the chaser is within the sight distance
- **THEN** the player stays visible, a short hint such as "Zu nah! Lauf erst ein Stück weg." appears, and the chase continues without a pause

#### Scenario: Chaser not in the room yet
- **WHEN** the player tries to hide before the chaser has arrived
- **THEN** the player is hidden

### Requirement: Hidden player is safe
A hidden player MUST NOT be found or caught. The player SHALL still see the room and the chaser, who searches in a visibly puzzled, funny way.

#### Scenario: Chaser searches next to the hiding place
- **WHEN** the chaser walks right beside the hiding place
- **THEN** the player is not caught
- **AND** the chaser shows puzzled German speech bubbles such as "Nanu? Wo steckst du denn?"

#### Scenario: Movement input while hidden
- **WHEN** the player presses a direction while hidden
- **THEN** the player stays hidden

### Requirement: Waiting long enough ends the chase
The chase SHALL end when the player has stayed hidden for the configured time, 30 seconds by default. The HUD SHALL show the remaining time.

#### Scenario: Waiting it out
- **WHEN** the player stays hidden for the full time
- **THEN** the chaser gives up and leaves, the player comes out, and an "Entwischt!" message appears

### Requirement: Player can come out early
The player SHALL be able to leave the hiding place at any time with the action key or button, labelled "Rauskommen". The chase then continues, and hiding again SHALL start the full time anew.

#### Scenario: Coming out too early
- **WHEN** the player comes out before the time is over
- **THEN** the player is visible at the tile from which they hid and the chase continues with a full meter
- **AND** the chaser cannot catch the player until the configured grace time has passed

### Requirement: Hiding places are reachable
Every marked hiding place SHALL be on a solid object with at least one reachable walkable neighbouring tile, and MUST NOT hide a story object that can be examined.

#### Scenario: Map check
- **WHEN** the automated map checks run
- **THEN** they fail and name the map and position of any hiding place that breaks this rule
