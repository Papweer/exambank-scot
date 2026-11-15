# Higher Computing Science: classification vocabulary

The course's own vocabulary for the classification: its topics, and what routine and challenging look like in it. The
fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are the
computing family's (`shared/classification/kinds/computing.md`); `docs/courses/classification.md` says how a course is
classified. Use the codes exactly. Computing has no relationships sheet, so this file has no Relationships section.

## Topics
A part's topic is the content its marks test (`SDD`, `CS`, `DDD`, `WDD`), and a question's unit is the content unit
with most of its marks. The course has no `SKILLS` topics, so a part's skills are always empty: the skills its
specification names (analysis, design, implementation, testing and evaluation) are taught inside each area of study and
are topics here (`SDD.analysis`, `DDD.analysis`, `SDD.testing`, `WDD.testing` …), what the candidate does with code
(writes it, reads it, designs it, tests it) is the part's kind, and problem solving is what the routine label measures.
Nor has the course a relationships sheet: a part's relationships are always empty.

The marks decide, not the context, and the language decides the unit: a program, or an algorithm in pseudocode or a
structure diagram, is `SDD` whatever its scenario (a streaming service's library in parallel arrays, a book shop's
records in an array of records); SQL is `DDD`; HTML, CSS and JavaScript are `WDD`. A minimum found by a loop is
`SDD.standard_algorithms`, by MIN() `DDD.sql_aggregates`. A part on a scenario's security, its legal position or its
environmental impact takes the `CS` topic of that content in whichever section it is set (encryption of a charity's
donations `CS.encryption`, a denial of service attack on a theme park's website `CS.cookies_dos`, a kennel's
intelligent heating `CS.environment`); the Computer Misuse Act is `CS.misuse_act`, other laws are off the course
(`OFF.legal`).

Software design and development. A part whose marks are for a linear search, a minimum or a maximum (or its
position), a count of occurrences, a running total or an average, input validation or a traversal with a condition is
`SDD.standard_algorithms`, designed or coded, on parallel arrays or an array of records, however many conditions it
combines; defining the record and declaring the array are `SDD.data_structures`, reading a file into it and writing
results out `SDD.file_handling`, and a part that asks for several takes the topic with most of its marks. Code built
around a pre-defined function (a substring, an ASCII code, modulus, a real number made an integer) is
`SDD.predefined_functions`. Parameters in code are `SDD.subprograms` (formal and actual parameters picked out or
matched, a function called and its result assigned, a mismatch at a call, a function or a procedure chosen for a step),
and so are scope and the benefits of local variables and of modular code; the data flow of a top-level design is
`SDD.design`, even when the question asks how it helps the programmer pass parameters. A trace table completed, or the
values a breakpoint or a watchpoint would show, is `SDD.testing` whatever the code, and so is the type of an error; an
error found in code, or its line corrected, takes the topic of what is at fault (a parameter mismatch
`SDD.subprograms`, a maximum's comparison the wrong way round `SDD.standard_algorithms`, a declaration inside a loop
`SDD.constructs`), and what given code outputs takes the code's topic. A judgement of a solution, given code included,
by the evaluation criteria (efficient use of constructs, robustness, maintainability, usability, fitness for purpose
against its requirements) is `SDD.evaluation`: a conditional loop that stops when the item is found, proposed as an
improvement, is evaluation; the search itself is a standard algorithm.

Database design and development. SQL whose marks include an aggregate function or GROUP BY is `DDD.sql_aggregates`; a
query that uses a saved query's result (or must, because an aggregate cannot go in WHERE) is `DDD.query_results`; any
other SELECT, with its equi-joins, criteria, wildcards, sorts and computed values, is `DDD.sql_select`; UPDATE, DELETE
and INSERT are `DDD.sql_modify`. A query design takes the topic of the SQL it plans, an expected output the topic of
the statement read, a faulty statement's errors the topic of the statement, and an aggregate function named for a
functional requirement `DDD.sql_aggregates`. Why a record cannot be added, or an INSERT fails, because of a key is
`DDD.keys`.

Web design and development. A form drawn as a wireframe is `WDD.wireframes`, written in HTML `WDD.forms`, and the
issues usability testing finds in it `WDD.testing`; a navigation bar's CSS is `WDD.nav_bar`, its pages in the site's
structure `WDD.structure`; an element shown or hidden by JavaScript is `WDD.javascript`, hidden by a CSS rule
(display: none) `WDD.css_layout`; a selector named, a rule's effect on given HTML or rules grouped is
`WDD.css_selectors`; spacing, float, clear, display and sizes are `WDD.css_layout`.

National 5 content that Higher code and pages build on (data types; selection, loops and their conditions; running
totals; HTML's head, body, headings, paragraphs, images, anchors and lists, and the link to an external stylesheet;
CSS's font, colour and alignment properties) is on the course and takes the topic it serves. National 5 knowledge the
Higher specification does not repeat (data protection and copyright law, standard file formats compared and their
compression, energy settings, firewalls) is off it when a part tests it for its own sake.

Kinds in this course: the family's kinds, a part that fits two taking the first of code, design, testing, trace,
analysis, calculation, explanation and recall. Code written or completed is `code`, and so is a fix or a change to given
code, written as code or described in words (how given code could be made more efficient included); a design notation
drawn or completed is `design`, and so is a given design corrected or changed, in its notation or in words. Evaluating
given code or a design (its fitness for purpose, efficiency, robustness, readability) is `testing`, as are test data, a
test table or plan, the type of testing or of an error, and a debugging technique named or described. Working through
given code, a query, a design or a page (what it outputs or does, the values of its variables, which line holds an
error), or applying a standard algorithm by hand to given data, is `trace`. Analysis of a scenario (its inputs,
processes and outputs, its end-user and functional requirements, its purpose, scope and boundaries) is `analysis`.

In Higher: writing, completing or rewriting code, SQL, HTML, CSS or JavaScript is `code`, and so are defining a record
structure and declaring an array, the line at fault rewritten, and a fix or a change to given code described in words
(the code to add to a function, 2025 Q9(e)(ii); how a function could be made more efficient, 2024 Q8(c); the changes
that make a procedure display every match, 2026 Q9(a)(iii)). A data flow table, an algorithm in pseudocode or a
structure diagram, a query design grid, an entity-relationship or entity-occurrence diagram, a wireframe and a
navigational structure are `design`. A test plan or test data, a debugging technique named or described, usability,
compatibility or input-validation testing named or described, the type of an error, and an evaluation of code, a design,
a database or a site (efficiency, robustness, maintainability, usability, fitness for purpose against its requirements)
are `testing`. Reading given code is `trace`: its output, a trace table or the values at a breakpoint or a watchpoint,
formal and actual parameters picked out, a variable's scope in it, what a line or a call does, the line at fault and why
the code gives a wrong result, a CSS rule's effect on given HTML, an SQL statement's expected output and the errors that
stop it giving the expected one. A boundary, a purpose, the scope, a process, an input or an output, an end-user or a
functional requirement identified from a scenario is `analysis`. Two's complement and floating-point conversions, a
range and the bits a number needs are `calculation`. A definition, an offence, a step of the fetch-execute cycle, a
factor, an element or a type of selector named is `recall`; how something works or why, an advantage with its reason and
a comparison (methodologies, graphics, cache sizes, keys, certificates and signatures) are `explanation`.

The current course is the revised Higher Computing Science specification first examined in 2019 (version 3.0, May 2023,
valid from session 2023–24), its content unchanged since. Its question paper (80 marks, 2 hours) has had, since the 2021
resource paper, Section 1, Software design and development and Computer systems (55 marks), then either Section 2,
Database design and development, or Section 3, Web design and development (25 marks each), its questions numbered
straight through; the 2027 exams keep this format. The 2021 paper is the resource paper given to centres (there is no
2020 paper). The 2019 paper (110 marks: Section 1, 25 short-answer marks; Section 2, 85; all four areas compulsory) was
set for the same content, so all of it is on the course. The CfE Higher papers (2015–2018: 90 marks; Section 1, 20
short-answer marks; Section 2, 70) were set for the first Curriculum for Excellence Higher, in two units, Software
Design and Development and Information System Design and Development: much of their content is on the current course
(data representation, the fetch-execute cycle and cache, records, parameters, standard algorithms, testing, relational
databases, CSS, JavaScript, encryption, intelligent systems), the rest is off it (`OFF`).

### SDD — Software design and development
- `SDD.methodologies` — Development methodologies (the iterative development process and agile methodologies described and compared: the client involved at the start and the end, or throughout with feedback on prototypes; teams of specialists working apart, or developers collaborating; detailed documentation, or little; progress against a plan, or in short sprints; predictive or adaptive; testing and evaluation as phases, or alongside coding; which suits a client or a project, and why)
- `SDD.analysis` — Software analysis (Analysis (a problem's purpose, scope (the deliverables and any time limit), boundaries (its limits and the assumptions made: valid inputs and ranges, the number of items, what the program need not do) and functional requirements as inputs, processes and outputs, identified from a scenario; a process as a manipulation of the data, not an input or an output))
- `SDD.design` — Design notations and data flow (top-level designs, refinements and the data flow IN and OUT of each step, arrays marked by brackets and single variables not, completed or written; designs in structure diagrams and pseudocode read, and why one misses a requirement; user-interface design with a wireframe; why the data flow helps the programmer: it gives each sub-program's parameters)
- `SDD.data_structures` — Data types and structures (records defined with fields of suitable types: string, character, integer, real, Boolean; an array of records declared for a given number of items; parallel 1D arrays declared; fields read and set with dot notation, data assigned to a record; a record against parallel arrays; the data types and structures a problem needs; why a count of the items stored is used when an array is only partly filled)
- `SDD.subprograms` — Sub-programs, parameters and scope (functions and procedures defined by their name, parameters and return value, and one chosen for a step; a function called with its actual parameters and its result assigned, and what a call does when it runs; formal and actual parameters picked out and matched, a mismatch in their number found and corrected; local and global variables, a variable's scope identified and explained from where it is declared; the benefits of local variables and parameter passing (memory used only while a sub-program runs, no clash between modules' variables, maintainability) and of modular code (reuse, modules tested and edited apart, errors easier to find, programmers working in parallel))
- `SDD.predefined_functions` — Pre-defined functions (substrings: the first characters, those before or after a given character, a character at a variable or a random position; a character's ASCII code and a code's character, characters classified by their codes; a real number converted to an integer; modulus for a remainder or divisibility; with National 5's length and random; their parameters in the right order and the result assigned)
- `SDD.file_handling` — File handling (sequential CSV and txt files opened or created, read into parallel arrays or an array of records, written to and closed; results or a count written to a named file)
- `SDD.standard_algorithms` — Standard algorithms (Higher's linear search, find minimum and maximum (the value or its position) and count occurrences, and National 5's input validation, running total within a loop and traversing an array: on parallel 1D arrays or arrays of records, designed or coded, with conditions on one or more fields or a target the user enters, every match displayed or a flag and a single message when none is found; a count or a total and the average of the values that meet a condition)
- `SDD.constructs` — Constructs and reading code (the National 5 constructs Higher code is built from: assignment, arithmetic and concatenation, simple and complex conditions with AND, OR, NOT and brackets, nested selection and ELSE IF, fixed and conditional loops and their terminating conditions; a line completed or corrected; what given code outputs or does, and why it gives a wrong result when the fault is in these constructs: a statement inside a loop that belongs outside it, an ELSE that always runs, a condition wrongly bracketed, the wrong array index)
- `SDD.testing` — Testing and debugging (a comprehensive final test plan and its benefit: every functional requirement tested; test data and test tables; syntax, execution and logic errors identified and explained; dry runs; trace tables completed for the lines where variables change; breakpoints and watchpoints named, described, told apart, and the values they would show)
- `SDD.evaluation` — Evaluation (a solution evaluated for fitness for purpose against its specification, efficient use of coding constructs (a conditional loop that stops when the item is found, loops and arrays rather than repeated code, parameters rather than global variables), usability, maintainability (readability, modularity) and robustness (coping with exceptional and incorrect data, an empty array or an index out of range, without crashing); a change that would make the given code more efficient or more robust, in its context)

### CS — Computer systems
- `CS.twos_complement` — Two's complement (positive and negative integers converted between denary and two's complement binary, usually 8-bit; the range an n-bit representation holds, −2ⁿ⁻¹ to 2ⁿ⁻¹ − 1; the largest value from the lowest, and the bits a number needs)
- `CS.floating_point` — Floating-point representation (positive and negative real numbers as a sign bit, a mantissa and an exponent: the binary point moved to give a fraction, the exponent in two's complement, negative for small fractions, in the course's 16-bit mantissa with its sign bit and 8-bit exponent; the bits shared between them: more for the mantissa gives precision, more for the exponent range)
- `CS.unicode` — Unicode and extended ASCII (Unicode's advantage over 8-bit extended ASCII: more bits for a character, so many more characters, other alphabets and symbols)
- `CS.graphics` — Bit-mapped and vector graphics (their relative advantages and disadvantages: pixels edited one by one and realistic images, or objects and their attributes edited, moved and layered independently and scaled without pixelation; file size as an image or its number of objects grows; which of two scaled graphics is the vector, justified)
- `CS.fetch_execute` — The fetch-execute cycle (the address set up on the address bus, the read line activated on the control bus, the instruction fetched from memory on the data bus into the instruction register, decoded and carried out; steps completed or described)
- `CS.performance` — Factors affecting performance (the number of processors or cores, the width of the data bus, cache memory (frequently used data and instructions, cache hits, fewer fetches from slower main memory, a larger cache against a smaller one) and clock speed, each with how it improves performance)
- `CS.environment` — Environmental impact (Environmental impact of intelligent systems (smart heating systems: learnt preferences, activity sensors, remote control; intelligent traffic control: cameras, sensors, signals and navigation keeping traffic moving; car management systems: start-stop systems, engine control units; how each cuts energy use, fuel and emissions))
- `CS.misuse_act` — The Computer Misuse Act 1990 (its three offences: unauthorised access to computer material, unauthorised access with intent to commit a further offence, unauthorised modification of programs or data; the offences identified in a scenario and their implications for individuals and businesses)
- `CS.cookies_dos` — Tracking cookies and denial of service (tracking cookies' risks: profiles of the sites a user visits, targeted advertising, privacy; DOS attacks: symptoms (slow performance, no access), effects on users and businesses, costs (lost revenue, labour to rectify the fault), types of fault (bandwidth consumption, resource starvation of the processor, memory or storage, DNS) and reasons (financial, political, personal))
- `CS.encryption` — Encryption and certificates (Encryption, digital certificates and signatures (public keys encrypt and private keys decrypt; digital certificates: what they hold (the site or organisation, its public key, the issuing certificate authority and its signature, dates, a serial number) and that they prove a website's or a sender's identity; digital signatures authenticate the sender and show the document has not been altered; certificates and signatures told apart))

### DDD — Database design and development
- `DDD.analysis` — Analysis and evaluation (end-user requirements as the tasks users expect to carry out; functional requirements as what the database must do to meet them, written as "a query to …" that searches, sorts, calculates or counts; a requirement the database cannot meet and what it would need; a solution's fitness for purpose and the accuracy of its output)
- `DDD.er_diagrams` — Entity-relationship modelling (entity-relationship diagrams for three or more entities, with their names, attributes, relationship names and cardinality, one-to-one, one-to-many or many-to-many, drawn from tables and their foreign keys or from a description; a many-to-many relationship resolved by a link entity into two one-to-many; entity-occurrence diagrams drawn from sample data, and the cardinality they show)
- `DDD.keys` — Keys and the data dictionary (primary, foreign and compound keys identified, defined and explained; why a compound key is or is not suitable: each combination must be unique and no part may be blank; why a record cannot be added, or an INSERT fails, because of its key; a data dictionary's entity and attribute names, keys, attribute types (text, number, date, time, Boolean), sizes and validation (presence check, restricted choice, field length, range))
- `DDD.sql_select` — SQL queries without aggregates (SELECT from two to four linked tables joined by equi-joins in WHERE; criteria with comparisons, AND and OR, and LIKE with the wildcards % and _, dates matched by a pattern or a range; ORDER BY on one or two fields, ascending or descending; computed values with aliases; designed in the query design grid, written, completed, read for their output or corrected)
- `DDD.sql_aggregates` — Aggregate functions and grouping (MIN, MAX, AVG, SUM and COUNT of a field or of a computed value, with aliases; GROUP BY on one or more fields, and why it is needed beside a non-aggregate field; ORDER BY on an aggregate; designed, written, read for their output or corrected: a missing GROUP BY, join or table, the wrong function or alias)
- `DDD.query_results` — Using the result of a query (an aggregate cannot be used in WHERE, so a saved query's result, an average, a maximum or a minimum, is used in a second query's FROM and WHERE: the records above or below the average, those matching the highest; designed, written, completed or described as the solution; a subquery accepted for the same)
- `DDD.sql_modify` — UPDATE, DELETE and INSERT (UPDATE that SETs one or more fields to a value or a calculation, a field increased by an amount or a percentage, WHERE with several conditions or a wildcard; DELETE FROM with a WHERE and a wildcard; INSERT INTO with its fields and values)

### WDD — Web design and development
- `WDD.analysis` — Website analysis (Analysis (a website's end-user and functional requirements identified from a scenario: a functional requirement names the feature that delivers it, a form to create an account, an element to watch or upload videos, JavaScript to show a player's details))
- `WDD.structure` — Website structure (multi-level navigational structures with a home page and two further levels, no more than four pages a level, the pages on the horizontal navigation bar shaded; drawn from a description, or checked against the requirements and against a page's navigation bar)
- `WDD.wireframes` — Wireframes and prototyping (wireframes for a page or a form, taking account of end-user requirements and device type: the horizontal navigation bar, the relative horizontal and vertical positions of text and media and the media's file formats, form inputs with labels, suitable controls (radio buttons or a drop-down list for a fixed choice), validation shown and a submit button; why a wireframe is not an effective design; low-fidelity prototypes made from wireframes, and their benefits to the developer and the client)
- `WDD.html` — HTML page structure (the page elements header, nav, main, section and footer, and div, identified on a page or written; the id attribute; the National 5 elements Higher pages use: head, title, body, headings, paragraphs, images, anchors and lists, and the link to an external stylesheet)
- `WDD.forms` — HTML forms and validation (form elements: input of type text, number, radio and submit, textarea, select with its options, size and multiple; length (maxlength, minlength), presence (required) and range (min, max) validation; values pre-populated and a radio button checked; a drop-down list against radio buttons)
- `WDD.css_selectors` — CSS rules and selectors (inline, internal and external CSS, and why an external stylesheet is efficient; grouping selectors to remove repetition; descendant selectors and the elements they style; class and id selectors; which of two rules applies to an element; a rule's effect on given HTML, element by element; the text and colour properties carried from National 5: font-family, font-size, color, background-color, text-align)
- `WDD.css_layout` — CSS appearance and positioning (display: block, inline or none; float left or right, and clear: both; margins and padding from a wireframe's spacing, and their effect on the width an element takes; height and width; why elements sit side by side or on new lines)
- `WDD.nav_bar` — Horizontal navigation bars (a nav element's unordered list styled with list-style-type: none, its items floated left with a width, its anchors displayed as blocks with padding, and a:hover's colours; completed, written or corrected)
- `WDD.javascript` — JavaScript mouse events (onmouseover, onmouseout and onclick calling functions, with this as a parameter or an element found by getElementById; functions that change an element's style (size, colour, display to show or hide it), its src for a rollover image, or call another function; a missing event or call found)
- `WDD.testing` — Testing and evaluation (usability testing of low-fidelity prototypes with personas, test cases and scenarios, and the issues it should find; testing input validation, the navigation bar's links and that media display correctly; compatibility testing on device types (tablet, smartphone, desktop: screen size and resolution) and browsers; a site evaluated for fitness for purpose and usability)

### OFF — Old course topics
Not on the current course: content of the first CfE Higher course (the 2015–2018 papers) that the current specification
dropped. The 2019, 2021 and later papers are all on it.
- `OFF.paradigms` — Programming paradigms (declarative languages: facts, rules, queries, variables and instantiation, recursion; object-oriented programming: classes and subclasses, inheritance, objects and methods, and how software is built from them; procedural, scripting and domain-specific languages compared)
- `OFF.rad` — Rapid application development (RAD: prototypes built and refined with the client, how it shortens development)
- `OFF.parameter_passing` — Passing by value and by reference (which a parameter needs and why, a copy against an address, the memory a copied array takes; formal and actual parameters themselves are on the course)
- `OFF.media` — Sound, image and video data and compression (sampling rate and depth, resolution, colour or bit depth and frame rate; uncompressed file sizes calculated in suitable units; compression described: run-length encoding, LZW, JPEG, MPEG, interframe and intraframe; standard file formats compared)
- `OFF.systems_software` — Operating systems and compatibility (operating system functions: memory, file and process management, input and output, access rights for groups of users; emulators, virtual machines and compatibility modes; software and hardware reasons a program will not run; interfaces: buffering, data format, voltage and protocol conversion, status signals)
- `OFF.web_technologies` — Web technologies (client-side and server-side scripting, what each generates and how it runs; database-driven websites and pages generated dynamically; search engines, search engine optimisation and meta tags; web apps against native apps)
- `OFF.information_systems` — Information systems and their management (public, private and hybrid clouds and their security; backup strategies and schedules, RAID mirroring, protection against data loss; open-source against proprietary software; the costs of scaling a system; online communities; features for users with impairments; security threats and precautions other than encryption: keylogging, brute-force attacks and partial passwords)
- `OFF.databases` — Database features (surrogate keys; reports: a total or a count placed in a report footer or a summary field; the tables, fields and criteria of a report's query are on the course as a query design)
- `OFF.legal` — Legislation (the Regulation of Investigatory Powers Act 2000 and its implications for businesses; data protection: the Data Protection Act and UK GDPR, consent to share personal data; the Copyright, Designs and Patents Act; the Computer Misuse Act is on the course)
- `OFF.environment` — Environmental impact other than intelligent systems (computers' energy use and its reduction, disposal and landfill, upgrading against replacing computers; intelligent heating, traffic control and car management are on the course)
- `OFF.other` — Other topics (anything else not on the current course; the question's note says what)

Off the course in the CfE papers: declarative and object-oriented features (2015 Q4, 2016 Q3, 2017 Q8, 2018 Q3), RAD
(2015 Q8, 2016 Q4), passing by value or by reference (2015 Q14(c), 2016 Q10(c)), media sizes and compression (2015
Q13(b), Q15(d); 2016 Q2, Q12(c); 2017 Q3, Q15(c)–(d); 2018 Q11(c), Q11(d)(ii)), operating systems and compatibility
(2015 Q15(a)–(c)(i); 2016 Q6, Q12(b); 2017 Q10(b); 2018 Q10, Q15(g)), web technologies (2015 Q6, Q13(c), Q16(e)–(f);
2016 Q8(b), Q11(b), Q11(d), Q14(a)–(b); 2017 Q11(d)–(e), Q13(b)–(c); 2018 Q13(a), Q13(d)), clouds, backups and other
information-system topics (2015 Q13(e), Q14(d); 2016 Q12(a), Q14(d); 2017 Q7, Q13(d), Q14(a); 2018 Q4, Q11(a),
Q14(f)–(g)), surrogate keys and reports (2015 Q12(d), 2017 Q4, 2018 Q6, Q14(e)), RIPA and data protection (2015 Q5,
2016 Q10(e), Q14(e), 2018 Q11(b)), energy and disposal (2015 Q15(e), 2016 Q9).

Still on the current course, though they may look old: two's complement and floating point (the effect of a 16-bit
mantissa and a 16-bit exponent included), Unicode against ASCII, bit-mapped against vector graphics (editing, scaling,
layering, the file size of an added object), the fetch-execute cycle and the buses, cache and multi-core processors,
public and private keys, digital certificates, tracking cookies, intelligent heating; records and arrays of records,
functions and procedures, formal and actual parameters, local and global variables, the benefits of parameters over
global variables; linear search with a REPEAT … UNTIL loop, minimum and maximum, count occurrences, input validation;
trace tables, breakpoints, watchpoints and error types; files created, written and closed; the analysis stage, agile
methodologies, usability testing of a website or an app; relationship types, entity-relationship diagrams, primary,
foreign and compound keys, the items of a data dictionary, the tables, fields and criteria a query needs; internal and
external stylesheets and their load times, the link to a stylesheet in the head, CSS rules for headings' font, colour
and alignment, inline styles, multi-level websites, JavaScript functions that change a heading's colour or an image's
size on onmouseover and onmouseout, a form's usability (labels, a drop-down list or radio buttons for a fixed choice).

## Routine or non-routine — in Higher Computing Science
The three Computing Science courses (National 5, Higher, Advanced Higher) apply one principle, the bank's rule in
`fields.md`. Whatever a kind of question needs every time it is set is routine, and a learnt answer is routine however
demanding it is to learn: writing, designing or tracing a standard algorithm the course teaches, applied in the
question's context, is routine however many marks the part carries and however many candidates lose marks on it, as a
long calculation the question leads the candidate through is routine in the sciences. A part is non-routine when the
candidate must devise logic the course does not teach as a whole: two standard algorithms combined in one loop or one
query; a condition, a data structure or a step particular to this question that the question does not lead to; an unseen
problem-solving task, one whose process the course has not taught; a judgement weighing several effects (a performance
or a security trade-off reasoned from the scenario); reasoning about given code or a design that needs a step beyond
tracing it, to find a logic error or what an output shows. An explanation of learnt content stays routine, applied to
the question's context or not. Where a report states a part's intent, it decides: a part it calls an 'A' discriminator
or an 'A'-level question, designed or intended to be challenging, testing the A grade criteria, or an unseen task is
non-routine; a part it calls a 'C'-level question, or whose marks proved less accessible to grade C candidates than
intended, is routine. That a higher-tariff part mixes 'C' and 'A' marks, that a report calls it problem solving where it
applies a standard algorithm, or that few candidates gain its full marks does not by itself make it non-routine, and
neither does a new context: every question sets one.

Higher's standard algorithms are the specification's linear search, finding the minimum and the maximum (the value or
its position) and counting occurrences, on 1-D arrays or arrays of records, with National 5's input validation, running
total within a loop and traversal of an array; records and arrays of records, sub-programs with parameter passing and
scope, the pre-defined functions, and reading and writing sequential files are taught as wholes too. The question paper
brief puts about 30% of the marks at 'A' type ("primarily in the context-based questions") and about 50% at 'C' type:
each section opens with short stand-alone questions, "predominantly 'C' mark questions, presented in a clear and concise
way, in a simple and/or familiar context", and goes on to context-based questions with both. But most 'A' marks sit
inside long design and coding parts built from practised steps ("Higher tariff design and programming language questions
typically have a mixture of C and A marks", 2022; large-tariff questions are "typically constructed to include 'C'-level
marks as well as 'A' discriminator marks", 2023, 2025): such a part is labelled by what its task as a whole asks, and a
standard algorithm coded with records stays routine however many marks it carries. The reports state four parts'
intended level, quoted below: 2023 Q9(d)(iii) a 'C'-level question, 2023 Q10(a) an 'A' discriminator, both parts of 2025
Q9(e) 'A'-level questions. Higher draws the line as National 5 does: a part that names the standard algorithm or
describes its steps (find the fastest, count those over, search for, read the file into) is routine however many marks
it carries; a design or code part of 4 marks or more that leaves the candidate to work out the solution from the
scenario's own rules (which algorithms, how they fit together, what is kept from one step to the next), the
context-based question's higher-tariff problem solving, is non-routine. With boundaries and the parts that need
reasoning or an insight of the candidate's own, non-routine parts come to about a tenth of the 80 marks a candidate
sits, as in the other courses of the bank.

Routine (`true`): the course's practised tasks, applied in the question's context. Whatever a kind of question needs
every time it is set is routine, even when the question does not point it out and many candidates miss it.
- Data representation: two's complement to and from denary, the range for a number of bits (32 bits, 2022 Q1), the
  largest number from the lowest and the bits a number needs (2025 Q1, 2026 Q1(b)); a floating-point conversion into the
  16-bit mantissa and 8-bit exponent, a negative number or a negative exponent included; how the bits given to the
  mantissa and the exponent change precision and range.
- The specification's statements and its support notes' accounts, recalled or explained and applied to the question's
  situation: the steps of the fetch-execute cycle; how each performance factor helps, a larger cache against a smaller
  one (2022 Q4, 2026 Q4); Unicode against extended ASCII; bit-mapped against vector graphics for an edit the question
  shows (2022 Q3) or a scaled image (2025 Q6); intelligent heating, traffic control and car management; the Computer
  Misuse Act's offences in a scenario (2023 Q6); tracking cookies; a DOS attack's symptoms, effects, costs, faults
  (resource starvation, 2024 Q9(d)(i)) and reasons; public and private keys, a certificate's contents, a signature's
  benefits; agile against iterative development, and which suits a client (2019 Q5, 2023 Q2, 2024 Q2, 2025 Q4); a
  comprehensive test plan's benefit (2022 Q6(e), content "clearly stated in the Higher Computing Science Course
  Specification"); debugging techniques, personas, test cases and scenarios, compatibility tests; why GROUP BY is needed
  and why an aggregate cannot go in WHERE; block against inline elements (2021 Q16(d), 2025 Q18(e)); the benefits of
  modular code, parameters and local variables (2023 Q9(d)(iii), "intended to be a 'C'-level question").
- Analysis in the course's forms: purpose, scope, inputs, processes and outputs identified from a scenario (2021 Q9(a),
  2022 Q8(a)); end-user and functional requirements, written as "a query to …", "a form to …", "JavaScript to …" (2019
  Q13(a), 2022 Q9(a), 2024 Q11(a), 2026 Q15(a); 2023 Q17(a), 2026 Q16(a)).
- Design: the data flow of a top-level design (2019 Q14(a), 2021 Q8(a), 2022 Q7(b), 2023 Q11(b), 2024 Q9(a), 2025 Q7(a),
  2026 Q10(b)) and why it helps the programmer (2021 Q8(c), 2024 Q9(b)); a design read and the requirement it misses
  (2022 Q6(a)); entity-relationship diagrams from tables, entity-occurrence diagrams from data, a link entity for a
  many-to-many relationship (2025 Q13(d)); query designs; wireframes of a page or a form with validation and a submit
  button; a navigational structure from a description.
- Algorithms and code built from the standard algorithms and the practised patterns, designed or coded, however many
  marks and however few candidates gain them all: a linear search, a minimum or a maximum (its value or its position), a
  count of occurrences, a running total and an average, a traversal with conditions on one or more fields or a target
  the user enters, a flag and a message after the loop when nothing matches, input validation, a file read into arrays
  or records ("an often-undertaken practical task", 2022 Q8(b)) or results written to one (2019 Q14(b), 2021 Q7(b)–(c),
  2022 Q6(c), 2023 Q9(e), 2024 Q4, Q7(b), Q9(c), 2025 Q3, Q7(b)–(c), Q8(b)(i), 2026 Q9(b)); a minimum or a maximum among
  the records that meet conditions, its starting value chosen to suit (2023 Q11(c), 2026 Q10(c)); the holes each of two
  players wins counted over parallel arrays and the result displayed, a lower score the better (2022 Q7(c)); record
  structures, arrays of records and parallel arrays declared; a function called with its parameters and its result
  assigned; a line using a pre-defined function (modulus for divisibility, 2024 Q6(a), 2026 Q8(a); substrings, 2019 Q2,
  2022 Q8(c), 2025 Q8(d)(ii), the position a variable or a random number); a condition completed (2023 Q7(a)); a line
  corrected to follow a rule the question states (2022 Q5(b)).
- Reading code: trace tables and the values at a breakpoint or a watchpoint; what code outputs; formal and actual
  parameters; a variable's scope; what a call does; an error that a trace of the given data shows, its line and its fix
  (a counter reset inside the loop, 2024 Q10(b); a declaration inside the loop, 2026 Q7(b); an ELSE that runs whenever
  nothing matches, 2023 Q8(b); a comparison the wrong way round, 2021 Q9(c)(iii); only the last match kept and the
  changes that display every match, 2026 Q9(a)); given code evaluated by the course's criteria, or the change that
  improves it (a conditional loop that stops when found, 2019 Q10(b), 2024 Q8(c); robustness, 2025 Q9(f); efficiency in
  context, 2021 Q6(b)).
- SQL and keys as the course practises them: SELECT with equi-joins over up to four tables, criteria with AND, OR and
  wildcards, sorts on one or two fields, computed values and aliases, aggregate functions of a field or of a computed
  value with GROUP BY and ORDER BY, a saved query's result used in a second query; UPDATE with a calculation and a
  complex condition, DELETE with a wildcard; the output of a SELECT on given data; the errors in a statement that does
  not give the expected output (a missing join, table, GROUP BY or aggregate: the specification's own suggested
  activity); a key's uniqueness or presence applied to a record the question says will not go in (2023 Q15(d), 2024
  Q12).
- Web pages as the course practises them: grouping selectors to remove repetition; a descendant selector named and its
  effect; the navigation bar's CSS; margins and padding from a wireframe's spacing; float, clear: both and display; the
  effect of rules on given HTML (2022 Q15(d), 2023 Q19(b)); form elements with required, maxlength or minlength, min and
  max, select with size or multiple; JavaScript events calling functions that change style, src or display, written or
  completed, a missing call found (2024 Q17(b)(i)); usability and compatibility testing.

Non-routine (`false`): the part asks for more than a practised task applied.
- Boundaries, elicited from the scenario rather than restated from it: the limits and assumptions the scenario implies
  and does not state (2023 Q10(a), "an 'A' discriminator"; 2019 Q11(a), 2022 Q7(a), 2024 Q8(a), 2026 Q6(a)).
- A design or a program of 4 marks or more worked out from the scenario's rules, the question naming no standard
  algorithm and setting out no steps (what to read, compare and keep is the candidate's to decide).
- Two standard algorithms combined in one loop, or logic the candidate must devise beyond them: a letter asked for again
  until it is not already in an array, then added to it, input validation and a linear search in one loop (2022 Q8(d):
  "the level of problem-solving"); state carried from one iteration to the next (a longest streak, a value compared with
  the one before); a search inside a search; every matching position collected into an array. A standard algorithm with
  an extra condition, on records or on string lengths stays routine.
- Reasoning about given code beyond what a trace shows: why a function fails for a case its design does not allow for,
  and the code to add (2025 Q9(e)(i)–(ii), both "intended to be … 'A'-level questions"); the effect of a faulty function
  on the code that calls it (an endless loop, 2024 Q8(b)(ii)); why faulty code still gives the right output for the data
  given (CfE 2018 Q15(e)(iii)).
- A layout or a design reasoned out from figures the question gives: two 600-pixel images that no longer fit a
  1210-pixel container once their margins are added (2025 Q18(d)(i)).
- A judgement weighing several effects, reasoned from the scenario: the effect of cache on two particular instructions
  (CfE 2017 Q15(b)(ii)); interframe compression judged for two kinds of performance (CfE 2017 Q15(d)(ii)).
- A query or a calculation whose route neither the question nor the course's practice sets out: quantities to combine
  that the question has not linked, a value to work out that it neither gives nor names.

The older courses are the CfE Higher (2015–2018) and the 2019 paper (the current content, all four areas compulsory); a
part is judged against the course it was set for. The CfE Higher drilled learnt answers on content the current course
dropped (file sizes of sound, images and video, compression techniques, declarative and object-oriented features, RAD,
operating system functions, clouds and backups, client- and server-side scripting, RIPA, passing by value or by
reference): they were routine for it. Its non-routine parts are of the kinds above: reasoning about given code or data
beyond a trace (2018 Q15(e)(iii)), the effect of cache on two particular instructions (2017 Q15(b)(ii)), interframe
compression judged for two kinds of performance (2017 Q15(d)(ii)). For a part these lists leave borderline, the reports
(2022–2025) find that most or many candidates manage the data representation calculations, records and arrays declared,
standard algorithms designed or coded, parameters and function calls, trace tables, entity-relationship diagrams, SQL of
the practised kinds and its output, wireframes, navigational structures and grouping selectors; only some or a few
manage, year after year, boundaries, logic of their own and reasoning about given code beyond what a trace shows. A
standard algorithm or a practised pattern written in context is not borderline: it is routine, though some went badly in
a year (a file read into a data structure, 2022 Q8(b); the holes won, 2022 Q7(c)).

## Challenging — in Higher Computing Science
Most of the parts the reports find challenging are routine tasks (explanations applied to the question, analysis, data
flow, evaluation, exact SQL and CSS), and a non-routine part need not be challenging. The reports (Qualifications
Scotland, 2022–2025; courses/higher-computing-science/reports/; part by part: course_reports.json, tools/reports.py) name
6–12 parts a year that only some or a few candidates managed, or that many or most could not, and 14–19 that most or
many managed, across the three sections (a candidate sits Section 1 and one of the other two). They define "most" as
over 70% (70% or more from 2025), "many" 50–69%, "some" 25–49%, "a few" under 25%. "Many were not able to …" and "most
did not …" mean fewer than half managed the part; "many could access at least 2 of the 3 marks", "most gained 2 or 3
marks" speak of partial marks and leave the part to its kind, as does a part they do not name. Their parts that "proved
more demanding than intended" (2022 Q6(e), Q7(c), Q8(b), Q8(c)(ii), Q8(d); 2023 Q9(d)(iii), Q10(a), Q17(a); 2025 Q9(e))
are how candidates did, taken into account in the grade boundaries, not a label of the part's demand. 2022's candidates
were weaker than usual ("a greater number of candidates who had not achieved the level of progression from National 5
than would normally be expected"). The schemes print no item statistics, there is no report for 2026 yet, and none
before 2022 was to be had (the Internet Archive was offline when they were looked for): the labels of 2015–2021 and 2026
rest on the kinds below. Every report finds code improving ("candidates appear to be improving at writing all forms of
code", 2024, 2025) and extended answers weak ("questions requiring an extended response using command words 'describe'
or 'explain' remain the most challenging", 2025; 2024 likewise).

Not challenging (`false`): what most or many candidates manage, year after year.
- Data representation: two's complement (2023 Q1: many; 2024 Q1(a): most, Q1(b): many; 2025 Q1(a): most, Q1(b): many);
  floating-point conversions (2024 Q3(a), 2025 Q8(c): most gained 2 or 3 of the 3 marks; "continued improvement",
  2024).
- Content learnt as the specification states it: the control bus's read line (2025 Q5(a): many), an
  improvement to a processor and why it helps (2025 Q5(b)(i)–(ii): most), a public key's purpose (2023 Q4: many), a cost
  of a DOS attack (2024 Q9(d)(ii): most); agile's suitability for a client who changes requirements (2025 Q4: many).
- Records and arrays: a record structure defined (2022 Q6(b)(i): most) and an array of records declared (2022
  Q6(b)(ii): many; 2023 Q11(a): most gained 3 of the 4 marks).
- Algorithms and code of the practised kinds: standard algorithms designed (2024 Q4: "the majority … made a good
  attempt"; 2025 Q3: most gained 3 or 4 of the 4 marks; 2025 Q7(b): many 3 or 4) or coded with records (2022 Q6(c):
  many); "much more familiar with the standard algorithms, and the coding and algorithm design questions were often well
  attempted" (2025); the first character as a substring (2022 Q8(c)(i): many); processes identified (2022 Q8(a): many);
  a design checked against its problem (2022 Q6(a): many).
- Sub-programs, improving since 2022: formal and actual parameters picked out (2023 Q9(b): improved; 2024 Q8(d):
  most), a function called with its result assigned (2024 Q6(b): many), a local variable identified (2023 Q9(d)(i):
  most), a local variable's scope explained (2024 Q10(d): most).
- Trace tables (2022 Q5(a): many, and the line corrected; 2024 Q10(a): many); a debugging technique named (2024
  Q10(c): many).
- Databases: entity-relationship diagrams (2022 Q9(b), 2023 Q12, 2025 Q11: most), an entity-occurrence diagram (2024
  Q11(b): most), a functional requirement with its aggregate function (2024 Q11(a): most); query designs with wildcards
  (2022 Q11(a): most) or with an aggregate and grouping (2024 Q13(c), 2025 Q12(a): many); a saved query's result used
  in a second query (2022 Q11(b)(ii), which the report calls (b)(i): most); SQL with a calculation and an equi-join (2022
  Q12(c): many), with an aggregate, two tables and GROUP BY (2023 Q15(b): many), with an aggregate, an alias and OR
  (2024 Q14(c): most); DELETE with a wildcard (2024 Q13(b): many); a SELECT's output on given data (2023 Q13: many; 2024
  Q14(b)(i), with a double sort, and 2025 Q10: most).
- Web pages: page elements identified (2022 Q13: many); wireframes of forms (2022 Q14, 2024 Q18(b)(i): many; 2023
  Q19(a), 2025 Q17(a): most); navigational structures drawn (2023 Q17(b), 2025 Q18(a): most) or checked (2022 Q15(a):
  many); grouping selectors (2022 Q15(c), 2023 Q18(a), 2024 Q15: most; 2025 Q18(c)(ii): many); float or inline for
  content side by side (2023 Q18(b): many); a descendant selector named and its effect (2025 Q17(b): many); personas
  (2024 Q16(a): many); compatibility tests by browser and device (2023 Q19(c), 2024 Q18(d): most).

Challenging (`true`): the kinds of task the reports find only some or a few candidates manage, year after year.
- Analysis, "an area of relatively poor performance" (2023):
  - boundaries, restated from the stem instead of elicited (2022 Q7(a): few; 2023 Q10(a): most could not; 2024 Q8(a):
    only some);
  - a website's functional requirements naming the feature (a form, an element, JavaScript) rather than restating the
    stem (2023 Q17(a): most could not; the assignment's 2023 and 2025 tasks likewise).
- The data flow of a top-level design, named as an area of challenge in 2022 and still with "room for improvement" in
  2024: each step's mark needs exactly the data in and out, arrays bracketed and single variables not, no extra
  parameters (2023 advice; the assignment's 2023 and 2025 tasks: many or some added or missed parameters).
- An explanation that must be applied to the question's context rather than stated generically, the reports' commonest
  complaint:
  - bit-mapped against vector for the edit shown (2022 Q3: most stated a characteristic instead); the vector graphic
    justified in technical terms (2025 Q6(a): many identified it without them);
  - why a larger cache outperforms a smaller (2022 Q4: many stated facts about having cache at all);
  - a resource starvation DOS attack (2024 Q9(d)(i): very few named a resource);
  - two benefits of a digital signature (2025 Q2: many gave one, some gave a certificate's);
  - agile and iterative development compared (2024 Q2: only some);
  - local variables and maintainability (2023 Q9(d)(iii): most did not make the link);
  - a comprehensive test plan's benefit (2022 Q6(e): few; test data instead of functional requirements);
  - given code evaluated in its context: its efficiency (2024 Q8(c): only some), its robustness (2025 Q9(f): only a
    few); the assignment's evaluations "generic" or "of a National 5 standard" (2022, 2023, 2025);
  - why GROUP BY is needed (2024 Q14(b)(ii): only some);
  - a key's rule applied: a key must be unique (2023 Q15(d): many left it out), a compound key's part cannot be blank
    (2024 Q12: only some);
  - block against inline elements (2025 Q18(e): few).
- Given code explained ("understanding code in an unfamiliar context and being able to answer 'explain' type questions
  about code is one of the more demanding areas of the course", 2024):
  - why it gives a wrong result, with reference to the code (2023 Q8(b): many did not reference it enough);
  - a call whose actual parameters do not match the formal ones, found and corrected (2022 Q7(d)(i)–(ii): many could
    not);
  - a missing call or event in HTML (2024 Q17(b)(i): only some);
  - a function's flaw and the code to add to it (2025 Q9(e)(i)–(ii): "very challenging"; many described a change
    rather than the addition).
- Design and code beyond the practised patterns, or turning on a trap:
  - a file read into a data structure in a design (2022 Q8(b): most could not, "despite this being an often-undertaken
    practical task");
  - a substring whose position is a variable (2022 Q8(c)(ii): few, where the first character went well);
  - logic of the candidate's own (2022 Q8(d): many could not cope with "the level of problem-solving"); holes won
    counted for each player with drawn holes counted for neither (2022 Q7(c), more demanding than intended).
- SQL with a trap:
  - an aggregate of a computed value (2025 Q13(b): only some combined SUM with the calculation);
  - the errors in a statement described exactly, which join and which table (2025 Q12(c): answers often incomplete);
  - a link entity's cardinality for a many-to-many relationship (2025 Q13(d): only a few; the assignment's 2025 task,
    only some).
- CSS and layout read closely:
  - the effect of rules on given HTML, element by element (2022 Q15(d): many could not say which colours went to which
    list items; 2023 Q19(b)(i): most missed grey text on a grey background);
  - a navigation bar's CSS completed in full (2024 Q17(a)(ii): only some);
  - clear: both after floated sections (2025 Q18(c)(i): some saw the float, fewer the clear);
  - margins added to widths (2025 Q18(d)(i): few), a device's resolution rather than its screen size (2025 Q18(d)(ii):
    few).
- A question that looks like a familiar one but asks something else: a larger cache rather than cache at all, a
  signature's benefits rather than a certificate's, the code to add rather than the code to change, a test plan's
  benefit rather than test data, a boundary rather than a restatement, processes rather than inputs or outputs, a
  website's feature rather than a user's wish, local variables' effect on maintainability rather than readability, a
  stem that makes a lower score the better one (a shorter race time, fewer shots on a hole: 2022).

Costing some candidates a mark, not challenging alone: the exponent of a floating-point number (2022 Q2: some gave a
negative exponent; 2023 Q3(a): "the exponent mark continuing to be the most challenging"), a submit button or a required
element left out of a form's wireframe (2023 Q19(a), 2025 Q17(a)), grouping left out of a query design (2025 Q12(a)), the
syntax to increase a field in UPDATE (2025 Q12(b): most gained 2 or 3 of 3; 2022 Q12(d), many could not, in a weaker
year), a debugging technique described once named (2024 Q10(c)), an element's technical name ("NAV is a suitable response
and not 'nav bar'", 2022), an answer in a hybrid of two languages (2022).
