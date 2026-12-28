# The application
<!-- role: everyone; id: application; app: shell -->

**In one line:** one application, installed or opened from the drive as a page, with the same screens for everyone: it opens on My work, names your one next step, checks what you type in plain words, works the design out live as you edit, and never loses a change.

## Say it simply

It is one building with five rooms. *My work* is the hall where your post waits; *Node* is your desk; *System* is the drawing office for a branch; *Programme* is the board room; *Explore* is the library, where anyone can read and try anything without changing it.

**Where the story lies:** a building has one door. This application has two (installed, or a page from the drive), but behind both are the same rooms: what differs is only what each door can run, and the page says so by name.

## The workspaces

| workspace | what it is for | what you do there |
|---|---|---|
| **My work** | what needs you now | open your key; see your one next step first, then your nodes behind and unsigned, the contract requests addressed to you, and your requests for the developer |
| **Node** | one node | read it; when it is yours, write it, bring its data in, save revisions and sign the day's work |
| **System** | a branch | every ADCS budget; a group's frame, mounts and people; contracts; sealing; a customer's case brought in |
| **Programme** | the programme | mission health per case (each KPI closed or not, by analysis or by evidence), per customer, the gates, the risks and beliefs, the organisation, and the decisions; what the drive does not hold yet (cost and price, a case's customer, the gate criteria, the risk register) is named as absent |
| **Explore** | today's design or any released one | see the tree, the health map with trace to cause, runs, campaigns and variations; open a released design (from design/ or design/archive/) and compare any two side by side; it changes nothing |

## The rail: every screen in five groups

Since 3.0 every screen sits on one rail, in five groups. The five workspaces above are entries of the rail, each in its group.

| group | screens |
|---|---|
| **Learn** | Home (what is waiting for you, as a learner, an editor or a reviewer: you choose, and this computer remembers), Learn, Connections |
| **Design** | Node, System, Cases and scenarios |
| **Run** | Explore, Visualise, MATLAB twin |
| **Change** | My work, Edit, Review |
| **Manage** | Programme |

The application opens on My work. Screens that are still being written say so, and say what they will hold.

- **Search.** Press **/** anywhere, or use the box above the rail. Every node, chapter (a group), case and scenario of the open design is searched, and, installed, every kept run. Choose a hit to go to it.
- **Links.** A screen has a link: the page's address ending in `#screen=` and the screen's name, for example `#screen=learn`. A node's link ends in `#node=` and its key.
- **Light or dark.** The theme button chooses light, dark, or this computer's own setting, and it is remembered.
- **Tours.** Every screen has a short tour. It shows once, the first time you open the screen; Help shows it again.

## Connections: how the nodes are wired

Connections (under Learn) draws the open design's wires. A wire runs from the node that gives a value to the node that reads it.

- **The group N2.** One row and one column per group. A cell is the number of wires from the row's group to the column's group; the diagonal is the wires inside a group, and all the cells add up to the design's wire count. A cell is coloured by the worst health of the nodes its wires feed, in the case chosen at the top (worked out as Explore, Health works it out; run evidence opened there is used here too). The word is in the legend and in each cell's tip, not only the colour.
- **A group's node N2.** Pick a group: every node of it, the ones with no wire too, the same way, with the wires that come in from other groups and go out to them counted.
- **A node's graph.** Pick a node: the nodes up to 3 wires upstream (what it reads) and downstream (what reads it), with the closures and loops among them. Choose 1, 2 or 3 levels; pick a box to move to that node, or open its page.
- **The impact of a test value.** Type a node's key, pick one of its fields and type a value, then **Work it out**. The design is worked out with that value, as the node editor's live view does; every node and closure it moves is listed and marked on the N2s and the graph. Nothing is written. **Clear the overlay** takes the marks away.

## Learn: the design as chapters

Learn (the first group on the rail) reads the open design as a book: one chapter for each group, one section for each node, in tree order (a node under the block it sits under). The line at the top counts what is not written yet: the nodes with no explanation, and the Learn rows not written across every node. Each chapter and each node gives its own count.

- **Learn.** What a node's Learn rows hold (design/schema.toml): the explanation, what has to be true, where it is valid, the relation (typeset when it is written in LaTeX), its derivation, and its sources, numbered and cited in IEEE style.
- **Algorithm.** The node's pseudocode beside the C, Rust and MATLAB the translator generates from it: the same translator the repository's tools run, for the node's own module. If the translator stops, it says so.
- **Validate.** The node's test vectors, run here in the interpreter, each pass or fail. The flight algorithms' vectors are held bit for bit, as the C and Rust tests hold them. Then its results table.
- **Simulate.** The scenarios that use the node directly: one whose case has a line naming it, whose flight software picks its algorithm, or which judges a requirement of a closure it is in. **Run** and **Visualise** open those screens.
- **A gap.** A row not written shows *not written yet — propose it*. **propose it** opens the Edit screen, with the node and the row handed to it.

Previous and Next walk every node of the design in this order. **Open its page** opens the node's own page.

## Case: one case end to end

**Case** (under Design on the rail) follows one case from top to bottom:
1. **The case:** its lines as it states them (mission, orbit, mass, the requirements), each with the node that declares it, and how many are not stated yet.
2. **The product and its parts:** the family the design loop chose (its selection), and the catalogue's products of the case's class. A part opens its sheet on the Catalogue screen.
3. **The budgets:** System's lines, each with its value, limit, margin and verdict.
4. **The closures:** each requirement against the value achieved, as Explore's Health works them out.
5. **The health:** the ADCS's worst health for the case, and each group's.
6. **The scenarios that fly it:** its own, then those whose product fits its class, with **Run** and **Visualise**.

What a run gives (the selection, the budgets' values, a closure judged by evidence) is in the runs. The installed application serves them; from a page, open the evidence files. Without them each such value says *evidence not in the opened design*.

## Catalogue: the part sheets

**Catalogue** (under Design) has a sheet for every record of the design's catalogue:
- a **part**: its nominal values, dispersion, interface, the families it serves, and the components and products that use it. A part whose status is *synthetic* opens with a warning: its values are made up for the tests;
- a **component**: its model, levels, HAL output and the parts that fill it;
- a **product**: its family, the classes it fits, its algorithms and the part in each slot;
- a **vendor datasheet**, kept apart: where it was read, how it was verified, its own words and the values it states.

A value the record does not state shows as *not stated*. Each key is shown as the record writes it, with its unit in its name.

## Installed, or as a page

| | installed | as a page, with nothing installed |
|---|---|---|
| **fly a case** | the C or the Rust flight software; each run kept in the store, with its figures and report | the Rust flight software, flown in the browser by the engine the page carries, with the same figures and report; each run kept in this browser and listed again when the page is opened again (save its channels, result or report to keep a copy elsewhere) |
| **fly a variation beside its base** | C, Rust, or soft OILS on the emulated flight computer | the Rust flight software, in the browser; both runs kept in this browser, tagged with the variation |
| **campaigns, sweeps of a setting, soft OILS, the flight build** | yes | no: the page names each and sends you to the installed application |
| **the precision orbit** | any epoch: it reads the whole DE440 ephemeris | 1 Dec 2026 to 1 Feb 2028, the part of DE440 the design carries; another epoch is refused by name |

A case flown in a page and the same case flown installed give the same verdicts. Their numbers can differ in the last digits, because the browser works out sines, exponentials and the like with a maths library of its own; the rule for such a difference is DR-vv-003 (every verdict the same, every metric within 5 %).

## A released design, and two side by side

Explore, *Released and compare*, lists every design the system engineer has released: the latest in `design/`, every earlier one in `design/archive/`, each with who released it and whether its signature holds. *Open in Explore* shows that design in place of today's: its tree, health map, runs and variations, with *Opened from* in the header. To come back, open today's design from the drive again.

*Compare* puts any two side by side: the open design, a released one, or a design file you add. It lists what differs: the group releases each holds, the values node by node (with the stated value on each side), the case rows, the closures and verdicts of a case (each design judged as *Health* judges one, on the same run evidence) and, table by table, the rows only one of them holds, as `tndb compare` counts them. Nothing is changed.

## Eight things it does for you

1. **It opens on My work.** Once your key is open, the first line is *Your next step*, with a button that opens the node.
2. **One next step, named.** On the node you write, the line under the toolbar says it: *Fix 3 checks*, *Save revision 5*, *Sign revision 4*.
3. **Checked as you type, in plain words, with the fix.** *Inputs and output: Give the answer's unit.* A test vector that disagrees says both numbers and their unit, and by how much.
4. **Live.** As you edit a node, *Live in today's design* shows its answer and every node and closure it moves, worked out by the health map's own code: a change to its content, and a change to what it reads (*w_n now reads fsw_tune_mtq_wn, not gc_0*), each closure with what it was and what it is now. Nothing is written to the design.
5. **Nothing is lost.** Every change is kept in this browser at once, every save is a revision, Undo takes back any change (one brought in from a table too), and a refusal changes nothing.
6. **One application, one vocabulary.** The same node page in every workspace; the words of the glossary; people and dates on signatures, not fingerprints.
7. **Examples always.** Every field shows an example of what goes in it, and Help opens on the guide for the screen you are on.
8. **It works where you are.** Installed, or as a page from the drive, offline. A browser that cannot open folders is told so, with what to do: open a design.tndb instead, or use Chrome or Edge.

## When something is refused

A refusal says by name what stopped it and what to do, and changes nothing. Put the named thing right and try again.

## When the code is the problem

Something the code must do that it cannot yet: a toolbox function, a port type, a picture or a check, a flight target or a rig channel, or a fault in the application, the engine, a translator, the flight software's runtime or the rigs. In **My work**, *Requests for the developer*, choose the node it holds up, say what is needed and give its example: the numbers that go in and what should come out, or the steps that show the fault. A request without its example is not written. It is written into the node's file (no signature is touched), every request on the drive is listed there, and the node's page says what it waits for. The developer builds it in an application release; until then the node stays open, or keeps its estimate.

## When something goes wrong

| what | what happens, and what you do |
|---|---|
| a released design is wrong | every earlier one is in `design/archive/`. The system engineer, in **System**, *Release a good design again*, chooses the last good one, gives it a new version and says why; it goes out with its flight images, the wrong one goes to the archive, and NOTES.md says why. Installed only: a page names the flight build it needs |
| a node file was saved by downloading | the node's page has *Save by downloading*: one file named after the node, in your Downloads folder, with your changes as a revision. Put it in its place, `groups/<group>/nodes/`, when the drive is back. Until then the subsystem engineer's **System** view, *Since each signature*, names the node as unchanged since its last signature |
| someone is away | their deputy (registered as their deputy in the group file) writes and signs their node, in their role; the signature says *deputy of* them, and checks against the registry |
| the drive cannot be reached | a save says so by name: which drive, and what to do. Your changes are kept in this browser; nothing is lost, only delayed. When the drive is back, save again |
