# Spielplangenerator

## About

Spielplangenerator is a configurable tournament scheduling application for sports organizations. It must generate complete schedules for competitions with one or more sports, age groups, teams, phases, and ranking rules.

The project will initially focus on:

- Bracket and knockout generation
- Round-robin generation
- Multiple sports within the same tournament
- Multiple age groups, potentially with different sports
- Multiple subgroups and tournament phases
- Configurable points and final placement rules
- Machine-readable and human-readable schedule output

## Goals

- Create valid schedules from a small tournament configuration.
- Avoid or clearly report scheduling conflicts instead of silently producing an invalid result.
- Support the same team only once in a match at a given time.
- Keep each age group and configured sport independent unless explicitly linked.
- Make ranking and placement logic deterministic and configurable.
- Allow the generated schedule to be reviewed, edited, or regenerated if the input data changes.

## Core Terminology

| Term | Definition |
| --- | --- |
| Tournament | The complete competition, including one or more age groups or groups. |
| Age group | A competition category for teams of a similar age or class. |
| Group | A subdivision of teams within an age group or tournament category. |
| Team | A participant in a group or knockout bracket. |
| Sport | The sport or game played by a matchup, for example volleyball or floorball. |
| Phase | A stage of the tournament, such as group stage or knockout stage. |
| Match | A scheduled encounter between two teams for a sport. |
| Slot | A time and building/playing-field allocation for a match. |
| Seeding | The ordering of teams before a phase begins. |
| Sport area | A tournament-wide area containing one or more buildings and their playing fields. |
| Building | A physical location in the sport area that contains one or more playing fields. |
| Playing field | A schedulable location where a match can take place, such as a court, pitch, hall, or lane. |
| Plan | The configured hierarchy of buildings and playing fields, their sports, and their availability over time. |

## Functional Requirements

### Tournament configuration

The system must allow an administrator to configure:

- Tournament name and date or date range
- A sport area plan with buildings and playing fields
- Available time slots for each playing field
- Age groups
- Sports
- Teams and their age group or competition group
- Minimum and maximum number of teams per group
- Which sports are played by each age group
- One or more phases per age group
- Required number of matches per team
- Constraints for building, playing field, sport, or phase availability
- A sport area plan with buildings and playing fields
- Available time slots for each playing field

The configuration must be validated before scheduling. Invalid configurations must return field-specific, actionable validation errors.

### Plan of the Sport Area

The tournament must support a separate `SportAreaPlan` that describes where matches may be scheduled.

#### Hierarchy

A sport area plan is structured as follows:

```text
Sport area
└── Building
    └── Playing field
        ├── Supported sport
        ├── Availability
        └── Scheduling properties
```

- A sport area may contain multiple buildings.
- A building may contain one or more playing fields.
- A playing field may support one or more sports.
- Multiple buildings may contain fields for the same sport.
- A physical field may be divided into logical fields if it is independently configurable and capable of hosting parallel matches.
- Buildings and fields must have stable, user-readable names or identifiers.

#### Buildings

For each building, the system must support:

- A unique name
- An optional address or location description
- An optional active/inactive state
- An optional opening and closing time
- The list of contained playing fields
- Optional building-wide unavailable periods

Building-wide unavailable periods take effect for every field in the building unless an exception is explicitly configured.

#### Playing fields

For each playing field, the system must support:

- A unique name within the building
- The building to which it belongs
- One or more supported sports
- Optional capacity or audience limits
- Optional field type, size, surface, or indoor/outdoor classification
- Optional setup and cleanup time
- An active/inactive state
- Availability periods and unavailable periods
- Optional fixed reservations or maintenance slots

A match may only be assigned to a field if:

- The field is active during the complete match slot
- The field supports the match sport
- The match slot does not overlap with an unavailable or reserved period
- Required setup and cleanup periods do not overlap with another match or reservation

#### Time plans

Every playing field must have an availability plan for the tournament date range.

The plan must support:

- Recurring availability, such as every day from 09:00 to 18:00
- Date-specific availability
- Date-specific overrides
- Building-wide and field-wide unavailable periods
- Match duration by sport
- Optional sport-specific duration or setup times
- Fixed blocked periods for breaks, ceremonies, or maintenance

Time plans must use an explicit time zone and must consistently handle daylight-saving changes.

#### Matching fields to sports

The scheduler must select only compatible fields for a match.

- Field sport compatibility is exact unless the configuration explicitly declares aliases or interchangeable sports.
- A field with multiple sports may host different sports in separate time slots.
- A match duration must be expanded by any configured setup or cleanup time for occupancy checking.
- If a sport has no active and compatible field at a required time, the schedule must report the conflict.

#### Manual overrides

Administrators must be able to:

- Assign a match manually to a field
- Move or swap matches between compatible fields
- Reserve a field for a non-tournament activity
- Mark a field or building unavailable for a period

Manual field assignments must trigger validation. An assignment that conflicts with field availability or sport compatibility must not be silently accepted.

#### Conflict reporting

When scheduling is incomplete or a manual change is invalid, the result must identify:

- The affected tournament, phase, match, and sport
- The affected building or playing field
- The unavailable or conflicting time period
- The closest valid alternative field or time slot, if one can be calculated

#### Example plan

| Building | Playing field | Supported sports | Availability |
| --- | --- | --- | --- |
| Sports Hall | Field 1 | Volleyball, Korbball | Saturday and Sunday, 08:00-18:00 |
| Sports Hall | Field 2 | Unihockey | Saturday and Sunday, 08:00-18:00 |
| Outdoor Area | Pitch 1 | Linienball | Saturday, 09:00-16:00 |

The sport area plan must remain independent from team assignments and match results. Changes to the plan must invalidate or require revalidation of affected generated field assignments.

### Team and group management

- A team belongs to exactly one age group for a given tournament.
- Teams may be assigned to subgroups manually or generated automatically.
- Group assignment must prevent two teams with the same organization/club from meeting if such a constraint is configured.
- A team must not be assigned to overlapping matches.
- A team must not participate in a match outside its assigned age group unless explicitly configured.

### Scheduling algorithms

The system must support at least:

- Single round robin: each team plays every other team once
- Double round robin: each team plays every other team twice
- Group stage followed by final placement or knockout rounds
- Knockout bracket: seeded or unseeded
- A configurable number of matches per team for mixed-sport tournaments

Algorithms must be separate from input/output concerns so that new formats can be added independently.

### Mixed-sport scheduling

- Matches must record the sport separately from the tournament and age group.
- The generator must distribute configured match counts between sports according to tournament rules.
- If an age group requires two matches per sport, the generator must ensure that team match totals satisfy that requirement whenever a valid schedule exists.
- The system must avoid repeatedly scheduling the same opponent or sport combination unless the format explicitly requires it.
- When a constraint cannot be satisfied, the system must explain which requirement was unmet.

### Group phases

- The number of subgroups may be derived from the configured team and subgroup size limits.
- Teams in the group phase must play only against teams in the same configured competition scope unless cross-group matches are enabled.
- Group standings must determine phase advancement and placement matches.
- Ties must be resolved using a configurable ranking rule list.

### Knockout and placement phases

- A knockout bracket must support rounds such as round of 16, quarter-final, semi-final, and final.
- Placement matches must support 1st/2nd, 3rd/4th, and additional positions.
- A team losing at a knockout stage must advance according to the configured placement rule.
- Seeding must use final group standings or a manually supplied seed order.
- The system must support rematches where explicitly configured and avoid them otherwise, subject to format constraints.

### Points and ranking

The system must support configurable match outcomes and ranking factors, including:

- Win points
- Draw points
- Loss points
- Match points instead of set or game points
- Goal, set, or point difference
- Goals, sets, or points scored
- Head-to-head result
- Draw/randomized fallback position

Default ranking for match-based tournaments should be:

1. Match points
2. Match wins
3. Point or goal difference
4. Points or goals scored
5. Head-to-head result

Each tournament must be able to override this order.

### Schedule constraints

The generator should support, as applicable:

- Available time windows
- Maximum matches per team per day
- Minimum rest time between matches for a team
- Maximum games of the same sport in sequence
- Building and playing-field availability
- Playing-field capacity or sport compatibility
- Fixed matches or reserved slots
- Maximum consecutive matches for a team
- Team or club separation rules

Constraint conflicts must produce a structured result listing affected teams, slots, phases, or matches.

### Schedule regeneration

- Administrators must be able to edit inputs and regenerate a schedule.
- Generated matches must have stable identifiers where possible so that later edits can preserve references.
- Manual corrections must not be overwritten silently.
- The system should distinguish a draft schedule from a validated/final schedule.

### Output

The generated schedule must provide:

- A grouped or chronological match list
- Team schedules
- Group standings
- Phase progression
- Building and playing-field assignment for every match
- Time and date for every scheduled match
- A warning/error report for constraints that could not be met

The primary output should be both human-readable and machine-readable. Suitable formats include a web view and exported JSON, CSV, PDF, or print layout.

## Domain Model

A possible initial model is:

- `Tournament`
- `AgeGroup`
- `Team`
- `Group`
- `Sport`
- `Phase`
- `TimeSlot`
- `Match`
- `MatchResult`
- `StandingRule`
- `ScheduleConstraint`
- `SportAreaPlan`
- `Building`
- `PlayingField`
- `FieldAvailability`
- `FieldReservation`
- `SportFieldAssignment`

The model must keep tournament configuration separate from generated schedules. Results and manual overrides should not replace the source configuration.

## Case Studies

### Urmiberg Cup

| Age Group | Sports |
| --- | --- |
| Young | Linienball (Field 1), Unihockey (Field 2) |
| Middle | Korbball (Field 1), Unihockey (Field 2) |

Requirements:

- Age groups must be scheduled independently.
- The number of matches should be balanced within each age group.
- Teams should play opponents from the same age group wherever possible.
- Large age groups may be split into subgroups.
- The competition uses a group phase followed by placement matches such as 1st/2nd and 3rd/4th.
- Mixed sports must be considered separately from final standings unless explicitly grouped into an overall result.

### Mythen Cup

| Age Group | Sports |
| --- | --- |
| Uni | Unihockey (Field 1), Volleyball (Field 2), Korbball (Field 3) |

Requirements:

- Every team must receive six matches.
- Each team must receive exactly two matches in each sport.
- Matchups award 2 points for a win, 1 point for a draw, and 0 points for a loss.
- Overall standings must be calculated across all three sports using those points.

### Volleyball Championship

| Group | Sports |
| --- | --- |
| Men | Volleyball |
| Women | Volleyball |

Requirements:

- Men and women must be scheduled separately unless mixed competition is configured.
- The team count determines subgroup formation.
- The tournament has a group phase followed by a knockout tournament.
- Advancement and seeding must be derived from group standings.

## Quality and Non-Functional Requirements

- Scheduling must be deterministic for the same configuration and random seed.
- Large tournaments must generate a schedule or report a clear limitation within a bounded execution time.
- Validation and generation results must be traceable and testable.
- Generated output must not depend on implementation-specific objects or database IDs.
- Time zones and daylight-saving changes must be handled correctly when date ranges are used.
- The user interface must clearly distinguish unscheduled, draft, generated, and final states.
- Exported schedules must retain team names, sports, buildings, playing fields, phases, dates, and times.

## Acceptance Criteria

The first usable version should support:

1. Creating a tournament with teams, sports, age groups, and time slots.
2. Generating a single round-robin schedule for at least one age group.
3. Generating the Urmiberg Cup-style group and placement phases.
4. Generating the Mythen Cup-style six-match mixed-sport requirement.
5. Generating the Volleyball Championship-style group and knockout phases.
6. Showing validation errors before generation when constraints are inconsistent.
7. Exporting the result in at least one machine-readable and one printable format.
8. Configuring a sport area with multiple buildings and multiple playing fields.
9. Assigning only compatible sports and available fields to generated matches.
10. Reporting field conflicts with the affected building, field, sport, and time period.

## Open Decisions

Before implementation, the following items should be confirmed:

- Should the application support more than one match per team in a time slot? -> not sure what the question is, a team cannot be in two matches at the same time.
- Which sports require live set or period results rather than a simple win/draw/loss score? -> every sport can be either time based or win based. If it is time based, the team with more scorerpoints wins.
- How should equal third-place teams be ranked in placement rounds? -> point difference
- Are bye rounds required when a bracket has a number of teams that is not a power of two? -> not sure
- Can teams be reused across age groups or must a team belong to only one age group? -> a team is only in one age group
- Should manual edits trigger automatic revalidation or only an explicit validation step? -> automatic revalidation
- Which export formats are required in the first release? -> make a sugestion, probaply pdf or something
- Is regeneration allowed to change match IDs or should references remain stable? -> allowed befor tournament start
- May one physical playing field be split into multiple independent logical fields? -> field is the smallest, then building, then area
- Should field setup and cleanup times be included automatically in match durations? -> depends, it should be possible to make a small break between mathes
- Can a field support a sport only during selected dates or time ranges, or is compatibility permanent? -> timeslots can be blocked, but default is everything available
- Should building-level availability override field-level availability or should the intersection be used? ->  intersection

## Web app

The repository contains a dependency-free browser application. It uses HTML, CSS, and JavaScript so it is easy to understand and publish.

### Run locally

1. Install Node.js.
2. Open a terminal in the project folder.
3. Run `npm start`.
4. Open `http://localhost:8080` in a browser.

Run the simple logic tests with `npm test`.

You can also open `index.html` directly in some browsers, but a local web server is recommended.

### Publish on GitHub Pages

1. Create a repository on GitHub and push this project.
2. Open **Settings** in the repository.
3. Open **Pages** in the sidebar.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select the `main` branch and `/ (root)` folder.
6. Save and wait for the deployment link.

### Current app features

- Configure a tournament name, dates, time slots, and point rules
- Add buildings and playing fields
- Assign one or more sports to each field
- Add age groups and teams
- Generate a single round-robin schedule
- Avoid two matches for the same team in the same time slot
- Assign matches only to fields that support the match sport
- Enter match scores
- Calculate match points, wins, draws, losses, and goal/point difference
- Save and load configuration in browser local storage
- Export the match list as CSV
- Print or save the schedule as PDF

## Specification