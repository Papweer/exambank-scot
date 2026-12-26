# Higher Computing Science: classification vocabulary

The course's own vocabulary for the classification: its topics. The fields themselves are defined for every course in
`shared/classification/fields.md`, and the kinds of task are the computing family's
(`shared/classification/kinds/computing.md`); `docs/courses/classification.md` says how a course is classified. Use the
codes exactly. Computing has no relationships sheet, so this file has no Relationships section.

## Topics
A part's topic is the content its marks test (`SDD`, `CS`, `DDD`, `WDD`), and a question's unit is the content unit with
most of its marks. The course has no `SKILLS` topics, so a part's skills are always empty: the skills its specification
names (analysis, design, implementation, testing and evaluation) are taught inside each area of study and are topics
here (`SDD.analysis`, `DDD.analysis`, `SDD.testing`, `WDD.testing` …), and what the candidate does with code (writes it,
reads it, designs it, tests it) is the part's kind. Nor has the course a relationships sheet: a part's relationships are
always empty.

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
- `SDD.methodologies` — Development methodologies
- `SDD.analysis` — Software analysis
- `SDD.design` — Design notations and data flow
- `SDD.data_structures` — Data types and structures
- `SDD.subprograms` — Sub-programs, parameters and scope
- `SDD.predefined_functions` — Pre-defined functions
- `SDD.file_handling` — File handling
- `SDD.standard_algorithms` — Standard algorithms
- `SDD.constructs` — Constructs and reading code
- `SDD.testing` — Testing and debugging
- `SDD.evaluation` — Evaluation

### CS — Computer systems
- `CS.twos_complement` — Two's complement
- `CS.floating_point` — Floating-point representation
- `CS.unicode` — Unicode and extended ASCII
- `CS.graphics` — Bit-mapped and vector graphics
- `CS.fetch_execute` — The fetch-execute cycle
- `CS.performance` — Factors affecting performance
- `CS.environment` — Environmental impact
- `CS.misuse_act` — The Computer Misuse Act 1990
- `CS.cookies_dos` — Tracking cookies and denial of service
- `CS.encryption` — Encryption and certificates

### DDD — Database design and development
- `DDD.analysis` — Analysis and evaluation
- `DDD.er_diagrams` — Entity-relationship modelling
- `DDD.keys` — Keys and the data dictionary
- `DDD.sql_select` — SQL queries without aggregates
- `DDD.sql_aggregates` — Aggregate functions and grouping
- `DDD.query_results` — Using the result of a query
- `DDD.sql_modify` — UPDATE, DELETE and INSERT

### WDD — Web design and development
- `WDD.analysis` — Website analysis
- `WDD.structure` — Website structure
- `WDD.wireframes` — Wireframes and prototyping
- `WDD.html` — HTML page structure
- `WDD.forms` — HTML forms and validation
- `WDD.css_selectors` — CSS rules and selectors
- `WDD.css_layout` — CSS appearance and positioning
- `WDD.nav_bar` — Horizontal navigation bars
- `WDD.javascript` — JavaScript mouse events
- `WDD.testing` — Testing and evaluation

### OFF — Old course topics
Not on the current course: content of the first CfE Higher course (the 2015–2018 papers) that the current specification
dropped. The 2019, 2021 and later papers are all on it.
- `OFF.paradigms` — Programming paradigms
- `OFF.rad` — Rapid application development
- `OFF.parameter_passing` — Passing by value and by reference
- `OFF.media` — Sound, image and video data and compression
- `OFF.systems_software` — Operating systems and compatibility
- `OFF.web_technologies` — Web technologies
- `OFF.information_systems` — Information systems and their management
- `OFF.databases` — Database features
- `OFF.legal` — Legislation
- `OFF.environment` — Environmental impact other than intelligent systems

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
