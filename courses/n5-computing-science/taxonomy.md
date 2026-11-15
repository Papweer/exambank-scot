# National 5 Computing Science: classification vocabulary

The course's own vocabulary for the classification: its topics, and what routine and challenging look like in it. The
fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are the
computing family's (`shared/classification/kinds/computing.md`); `docs/courses/classification.md` says how a course is
classified. The course has no relationships sheet, so a part's relationships are always empty. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`SDD`, `CS`, `DDD`, `WDD`). The course has no skills codes, so a part's
skills are always empty: the specification's skills (analysis, design, implementation, testing, evaluation) are content
here, topics in each area; the kind of task says what the candidate does, and the problem solving the papers reward is
what the routine label measures. A question's unit is the unit with most of its marks.

The marks decide, not the context: code that checks a booking's input is `SDD.input_validation` whether the scenario is
a database, a website or a game; SQL is `DDD` and HTML, CSS and JavaScript are `WDD` wherever they appear; a computer
systems question set inside a program (the part of the processor that stores a value while the code runs, the bits a
password needs in extended ASCII, how a map in an app is stored) takes its `CS` topic, as the reports read it ("a
computer systems question … framed in the context of a complex coding question", 2023). Encryption and firewalls are
`CS.security` wherever data is sent or protected (bank details, an e-mail, payments on a website); the UK GDPR is
`DDD.gdpr` and the Copyright, Designs and Patents Act `WDD.copyright` in any scenario (photographs in a program,
artwork in a database). A program's data types and structures are `SDD.data_types`, a database attribute's type, size
and validation `DDD.data_dictionary`. How bit-mapped and vector graphics are stored is `CS.graphics`; file formats,
compression and what makes a file large are `WDD.media`.

A design or code takes the topic of what it implements, not of its notation: input validation designed or written for
any condition (a range, a length through the length function, a list of allowed values, a comparison with another
input) is `SDD.input_validation`, the function inside it included; a running total, a count or an average of values
entered or held in an array, the array's traversal included, `SDD.running_total`; a loop that only repeats an input,
stores values in an array or displays or checks each element `SDD.loops`; a selection (IF, ELSE IF, nested IFs,
complex conditions) `SDD.selection`; a calculation, an assignment, or an output joining text and variables
`SDD.expressions`, a calculation that adds to a total inside a loop the design already gives included; round, random
and length used on their own (a value rounded, a random number stored or used as an array's index, a string's length)
`SDD.functions`. When a part combines several, its topic is the one with most of its marks, a standard algorithm before
the constructs inside it. `SDD.design` is for the design notations themselves: a technique named or another
suggested, a design worked through with test inputs, a step refined where no single algorithm or construct carries the
marks; a construct identified in a design takes the construct's topic (the type of loop `SDD.loops`, a condition
`SDD.selection`). A program's user interface is `SDD.interface`; the iterative process and a program's inputs,
processes and outputs `SDD.development`; translators and machine code `CS.translators`.

Reading given code takes the topic of the construct the answer turns on: a value from an expression
`SDD.expressions`, an output through a selection `SDD.selection`, why a loop never runs or what a Boolean flag that ends
a loop is for `SDD.loops`. Test data, test tables and the type of an error with its correction are `SDD.testing`. A
judgement of a program in words (fitness for purpose, efficient use of coding constructs, robustness, readability: why
code is inefficient or how to make it efficient, what a faulty output shows the program lacks, how indentation or
meaningful names help) is `SDD.evaluation`; code rewritten more efficiently takes the construct it uses (a loop
replacing repeated lines `SDD.loops`, or `SDD.running_total` when it totals; ELSE IF or nested IFs for separate IFs
`SDD.selection`).

In databases, a given SQL statement read, explained or judged (its output, why it changes or deletes more records than
intended, why its values are in the wrong order, why it is not fit for purpose) takes the topic of its operation
(`DDD.select`, `DDD.modify`), and so does the statement rewritten; `DDD.testing` is for how a query is tested and
evaluated (an expected output found and compared with the actual output, accuracy of output). Keys marked on an
entity-relationship diagram, and why a primary or a foreign key is used, are `DDD.erd`; why an insertion breaks
referential integrity, or why it should be in place, `DDD.integrity`. A query planned in the course's table (fields,
tables, search criteria, sort order) is `DDD.query_design`; written in SQL, `DDD.select`.

In websites, a page drawn or described as a browser shows it is `WDD.css` when its styles decide the marks (alignment,
colours, fonts, sizes) and `WDD.html` when its elements do (a list's bullets or numbers, a hyperlink underlined, the
order of headings, paragraphs and media). A media element written with its source is `WDD.html` when the element or its
attributes earn marks, `WDD.hyperlinks` when only the address does (a file's relative path completed); an anchor, a
link's type (internal or external) and its addressing (relative or absolute) are `WDD.hyperlinks`. A requirement taken
from users' comments is `WDD.analysis` (`DDD.analysis` for a database); a test of a website, or a page or a design
judged against its requirements, `WDD.testing`.

Kinds in this course: the family's kinds, a part that fits two taking the first of code, design, testing, trace,
analysis, calculation, explanation and recall. Code written or completed is `code`, and so is a fix or a change to given
code, written as code or described in words (how given code could be made more efficient included); a design notation
drawn or completed is `design`, and so is a given design corrected or changed, in its notation or in words. Evaluating
given code or a design (its fitness for purpose, efficiency, robustness, readability) is `testing`, as are test data, a
test table or plan, the type of testing or of an error, and a debugging technique named or described. Working through
given code, a query, a design or a page (what it outputs or does, the values of its variables, which line holds an
error), or applying a standard algorithm by hand to given data, is `trace`. Analysis of a scenario (its inputs,
processes and outputs, its end-user and functional requirements, its purpose, scope and boundaries) is `analysis`.

In National 5: code, SQL, HTML, CSS and JavaScript written or completed are `code`, as are changes to given code
described in words (a loop's limit taken from the user so that any number of stages is processed, 2024 Q11(b); a program
edited to pick by whiteness, 2021 Q13(c); repeated rounds made efficient, 2025 Q12(a)) and an error's type named with
its correction written; a refinement, a user interface, a wireframe, a navigational structure, an entity-relationship
diagram and a query design are `design`, and so is a fix to a given design described (a design's averages corrected,
2021 Q10(c)); test data, a test table, the type of a test or of an error, and a program, an interface, a query or a page
judged for fitness for purpose, efficiency, robustness or readability (why a design grows less efficient as seats fill,
2022 Q8(c)(iii)) are `testing`; working out what given code, a design, a query or HTML and CSS does (an output, a value,
the purpose of a line or a variable, the records a statement changes, a page drawn as a browser shows it) is `trace`; a
program's inputs, processes and outputs, and a database's or a website's end-user and functional requirements identified
from a scenario or users' comments, why a request is one or the other included, are `analysis`; a conversion between
binary and denary and the bits a text needs are `calculation`; "describe" and "explain" answers are `explanation`,
learnt or not (how a bit-mapped graphic is stored, why a stage is returned to, why a program is compiled, why a record
breaks referential integrity); naming what a given design, code or image shows (its design technique, its loop's type,
its logical operator, a vector object and an attribute, the mantissa and the exponent of a representation) is `recall`,
as is stating a data type, a validation, an attribute type, a translator, a part of the processor, a file format, a law,
a type of link or addressing, or a JavaScript event.

The current course is the National 5 specification first examined in 2018, in its version 3.0 (May 2023, valid from
session 2023–24), which made Database design and development and Web design and development options in the question
paper and the assignment, as they had been since 2021–22. The 2021–2026 papers (80 marks in 1 hour 30 minutes: Section
1, Software design and development and Computer systems, 55 marks; then either Section 2, Database design and
development, or Section 3, Web design and development, 25 marks each; 2021's is the resource paper given to centres)
were set for it, and the 2027 papers keep the form. The 2018 and 2019 papers (110 marks in 2 hours: Section 1, 25 marks
of short questions; Section 2, 85) were set for the same content with all four areas compulsory, their databases and
websites mixed through both sections. The 2014–2017 papers (90 marks in 1 hour 30 minutes: Section 1, 20 marks of short
questions; Section 2, 70 of context-based ones) were set for the first National 5 course, in two units, Software Design
and Development and Information System Design and Development: its programming, data representation, computer
architecture, translators, linked tables, websites and media are on the current course; its hardware, networks,
security risks, laws other than the Copyright, Designs and Patents Act, disposal of equipment, information systems'
features and users, file-size calculations and flat-file databases are not (`OFF`). Questions are numbered straight
through each paper.

### SDD — Software design and development
- `SDD.development` — Development process and analysis (the iterative development process: analysis, design, implementation, testing, documentation and evaluation, and why a stage is returned to: errors found in testing, a program not fit for purpose, a new requirement; analysis: a problem's purpose and functional requirements as its inputs, processes and outputs, identified from a scenario or completed in a table)
- `SDD.design` — Design techniques (structure diagrams with their process, loop, selection and predefined-process symbols, read from the top down and from left to right; flowcharts with their terminal, input/output, decision, process and predefined-process symbols; pseudocode with numbered steps and refinements; a technique named from an example or another suggested, why one is chosen; a design worked through with test inputs, or why it need not change for a new case; a step refined where no single algorithm or construct carries the marks)
- `SDD.interface` — User-interface design (a program's inputs and outputs designed as a wireframe: each input with its prompt and input area or control, a labelled output area, a button; a given interface judged for missing inputs or controls)
- `SDD.data_types` — Data types and structures (character, string, integer, real and Boolean; 1-D arrays, their index and the type of data they store; the most suitable type or structure for given data and why: whole numbers as integers, a true-or-false answer as Boolean, a single letter as a character, a list of values as an array; the number of variables a program needs)
- `SDD.expressions` — Assignment, arithmetic and concatenation (values assigned to variables; expressions with +, −, *, / and ^ (exponentiation); a calculation written for a line or a step of a design, one that adds to a total inside a given loop included; strings and variables joined with & or the language's own operator, an output line combining text and variables; the value an expression gives)
- `SDD.selection` — Selection and logical operators (IF, ELSE, and ELSE IF or nested IFs; simple conditions with <, >, ≤, ≥, = and ≠; complex conditions with AND, OR and NOT; a logical operator or the condition in code or a design identified; a condition completed or written for a rule; separate IFs rewritten as ELSE IF or nested IFs to make fewer comparisons; the output of a selection for given values)
- `SDD.loops` — Fixed and conditional loops (fixed loops, FOR and FOR EACH, and conditional loops, WHILE and REPEAT … UNTIL; the type of loop in code or a design; which type a problem needs and why; a loop's condition or its number of repetitions; repeated lines replaced by a loop; values stored in an array, displayed or checked one by one as the loop traverses it; a Boolean flag that ends a loop; a loop that never runs or runs once too often)
- `SDD.functions` — Predefined functions (random, round and length with their parameters: a random number in a range stored, or used as an array's index; a value rounded to a number of decimal places; the number of characters in a string; which function a task needs and why a predefined function is used)
- `SDD.input_validation` — Input validation (the standard algorithm: an input repeated inside a conditional loop until it is acceptable, an error message inside the loop; its condition for a range, a length, a list of allowed values or another input; designed, written, completed or explained; why an IF statement alone is not enough)
- `SDD.running_total` — Running total within a loop (the standard algorithm: a total set to zero and added to inside a loop, over values entered or held in an array, the array traversed by its index or with FOR EACH; a count of values that meet a condition; an average from the total; the algorithm identified in given code)
- `SDD.testing` — Testing (normal, extreme and exceptional test data for a problem, chosen or classified; a test table completed with inputs and expected results; syntax, execution and logic errors identified from code or a description, and corrected)
- `SDD.evaluation` — Evaluation (a program judged for fitness for purpose, efficient use of coding constructs, robustness and readability: internal commentary, meaningful identifiers, indentation, white space; why code is inefficient, or how it could be made more efficient, described; what a faulty output shows the program lacks; the readability of given code improved or explained)

### CS — Computer systems
- `CS.binary` — Binary integers (positive integers stored in binary; 8-bit binary converted to denary, and denary to 8-bit binary)
- `CS.floating_point` — Floating-point representation (positive real numbers stored as a mantissa and an exponent; the mantissa and the exponent identified in a representation such as 0.18563 × 10⁴; how a real number is stored, described)
- `CS.text` — Text (characters stored in extended ASCII, 8 bits each, 7-bit ASCII accepted in the older papers; the bits needed for a word, a name or a password, spaces and symbols counted; the characters a number of bits holds)
- `CS.graphics` — Vector and bit-mapped graphics (vector graphics stored as objects, rectangle, ellipse, line and polygon (text accepted by the papers), with attributes such as co-ordinates, fill colour and line colour, an object and one of its attributes identified in an image; bit-mapped graphics stored as pixels, each pixel's colour a binary value; which method stores a photograph)
- `CS.architecture` — Computer architecture (the processor's registers, arithmetic logic unit and control unit and what each does while a program runs: holding values temporarily, calculating and comparing, controlling the transfer of instructions; memory locations with unique addresses; the data bus and the address bus and what each carries between memory and the processor)
- `CS.translators` — Translators (high-level code translated to machine code, binary instructions; interpreters and compilers: how each translates, which is used while a program is developed and which when it is released or runs without further translation, why a program is compiled, an advantage of each)
- `CS.environment` — Environmental impact (the energy computers use and its effect on the environment, a carbon footprint included; reducing it through monitor settings such as brightness, power-down settings, low-power modes, standby and closing applications, in an office, a school or a phone)
- `CS.security` — Security precautions (firewalls, blocking unauthorised access between networks; encryption, data scrambled so that it cannot be understood if intercepted, in e-mails, payments and other electronic communications)

### DDD — Database design and development
- `DDD.analysis` — Database analysis (Analysis (end-user requirements, what users must be able to do, and functional requirements, what the database must store, search, sort and output, identified from a scenario or users' comments, and told apart))
- `DDD.gdpr` — UK GDPR (UK General Data Protection Regulation (implications for individuals and businesses that data is processed lawfully, fairly and transparently, used for the declared purpose only, limited to what is needed, accurate, not kept longer than necessary and held securely; a breach in a scenario explained; why data that is not personal is not covered))
- `DDD.erd` — Entity-relationship diagrams and keys (two entities with their attributes, missing attributes added from a scenario; primary and foreign keys marked; a one-to-many relationship drawn and named; why a primary key and a foreign key are used)
- `DDD.data_dictionary` — Data dictionary and validation (entity and attribute names, keys, attribute types (text, number, date, time, Boolean) and sizes; text for numbers kept with leading zeros or spaces; validation: presence check, restricted choice, field length and range, chosen for an attribute or described; the purpose of a data dictionary)
- `DDD.query_design` — Query design (the course's table of fields, tables, search criteria and sort order, completed for a stated output from one or two tables)
- `DDD.select` — SQL SELECT (SELECT, FROM and WHERE with =, <, >, AND and OR; an equi-join between two tables; ORDER BY on up to two fields, ascending or descending, completed from a sorted output; a statement written, completed or corrected; the output of a statement written from given data; why a query gives the wrong output)
- `DDD.modify` — SQL INSERT, UPDATE and DELETE (records added with or without the field names, the values in the fields' order; fields changed with SET and WHERE; records removed with DELETE FROM and WHERE; a statement that changes or removes more records than intended, or inserts values in the wrong order, explained and rewritten, usually by its primary key)
- `DDD.integrity` — Referential integrity (a foreign key's value must exist in the linked table: why an insertion is refused, a problem that arises without it, why it is in place before records are added)
- `DDD.testing` — Database testing (Testing and evaluation (an SQL operation tested by working out its expected output and comparing it with the actual output; a query's fitness for purpose and the accuracy of its output evaluated; how an expected output shows that a statement works))

### WDD — Web design and development
- `WDD.analysis` — Website analysis (Analysis (a website's end-user requirements and functional requirements identified from a scenario or users' feedback, told apart, and why a request is one or the other))
- `WDD.structure` — Website structure (a navigational structure diagram of a home page, up to four linked pages and external links, its arrows in the directions of the hyperlinks; hierarchical and linear structures)
- `WDD.wireframes` — Wireframes and prototypes (Wireframes and low-fidelity prototypes (a page's wireframe of its text, media, navigational links and interactive elements stacked vertically, completed from requirements; consistency across pages; navigation aids on a page; low-fidelity prototypes made from wireframes; what each is for and how they differ; a design checked against functional requirements))
- `WDD.copyright` — Copyright, Designs and Patents Act 1988 (text, graphics, video and audio used on a website: permission or a licence needed, the creator's rights, the Act named in full)
- `WDD.media` — Media file formats and file size (the audio formats WAV and MP3 compared for compression, quality and file size; the bit-mapped formats JPEG, GIF and PNG compared for compression, animation, transparency and colour depth; how resolution, colour depth and sampling rate affect file size and quality; why files are compressed; a format chosen, or a file made smaller, for a stated use)
- `WDD.html` — HTML (html, head, title, body, headings, paragraphs, div, link, ordered and unordered lists with their items, img, audio and video with their sources, controls, width and height; code written, completed or read; how a page's elements appear in a browser)
- `WDD.hyperlinks` — Hyperlinks and addressing (anchors; internal and external hyperlinks; relative and absolute addresses; a file's relative path from a folder structure; links to a point within a page)
- `WDD.css` — Cascading Style Sheets (inline, internal and external CSS and why an external sheet is used; selectors, classes and IDs; font-family, font-size, color, text-align and background-color; a rule written for a stated style, a class created and applied in the HTML; how styled text appears in a browser, the rule that wins and what is inherited from the body or a div included)
- `WDD.javascript` — JavaScript events (onmouseover and onmouseout for an image or text that changes as the pointer moves over or away; the language named)
- `WDD.testing` — Website testing (Testing and evaluation (tests that a website matches its user-interface design, that links and navigation work, that media display correctly and that pages are consistent; a broken link's cause; a page or a design judged fit for purpose against its requirements))

### OFF — Old course topics
Not on the current course: content the first National 5 course (the 2014–2017 papers, units Software Design and
Development and Information System Design and Development) had and the current course dropped. The 2018 and 2019 papers
were set for the current content.
- `OFF.hardware` — Hardware (input and output devices; storage devices, magnetic, optical and solid state, compared; RAM and ROM; interfaces and what they do; processor speed, cores and memory compared; system requirements and a device's compatibility; tablets, laptops and phones compared)
- `OFF.networks` — Networks and the internet (client/server and peer-to-peer networks; wired and wireless connections compared; the hardware that connects to the internet; cloud storage; a web browser's features such as its history, private browsing and zoom; search engines; what URL stands for, a domain name)
- `OFF.security` — Security risks and other precautions (viruses, keyloggers, phishing, identity theft and hacking; security suites and anti-virus software; biometrics and passwords; concerns about downloads or public Wi-Fi)
- `OFF.legislation` — Other laws (the Computer Misuse Act 1990, the Communications Act, the Data Protection Act 1998 named or its data subjects' rights, health and safety regulations; a duty the UK GDPR also states, asked as such, is `DDD.gdpr`)
- `OFF.environment` — Disposal of equipment (old computers and phones disposed of safely or recycled, and its environmental impact)
- `OFF.information_systems` — Information systems (an information system's purpose, features and functionality; types of user such as novice and expert; accessibility features; interfaces for kiosks, touchscreens, phones and desktops compared; templates; the advantage of a type of selection such as a drop-down menu or option buttons)
- `OFF.file_size` — File-size and storage calculations (a bit-mapped graphic's file size from its dimensions, or from its size in inches, its resolution in dots per inch and its colour depth, the units converted; how many files a storage device holds)
- `OFF.databases` — Flat-file databases (flat files and their problems: duplicated data, inconsistencies, insertion, deletion and update anomalies; the advantages of linked tables over them; field types the course no longer has: graphic or object, link)
- `OFF.other` — Other topics (anything else not on the current course; the question's note says what: a development environment's editing features, versions of an app for different devices)

Still on the current course, though they may look old: binary and floating-point representation, ASCII text, vector
and bit-mapped graphics; the processor's registers, arithmetic logic unit and control unit, buses and memory addresses;
machine code, interpreters and compilers and their advantages; structure diagrams, flowcharts, pseudocode and the
reference language; input validation, running totals and arrays; predefined functions; test data, error types and
readability; linked tables with primary and foreign keys, the field types text, number, date, time and Boolean, the
validations presence check, restricted choice, length and range; a search or a sort on two fields described in words,
as the first course asked it; the UK GDPR (2019 Q14(d) on) and the Copyright, Designs and Patents Act; navigational
structures, navigation aids on a page (a navigation bar, a home button, breadcrumbs), internal and external hyperlinks,
relative and absolute addressing, HTML, CSS and JavaScript mouse events; the file formats JPEG, GIF, PNG, MP3 and WAV,
and a video format for a page's media; how sampling rate, resolution and colour depth affect file size, compression;
wireframes and low-fidelity prototypes; consistency and testing of websites; firewalls and encryption; energy use. A
part on one of these is on the course.

## Routine or non-routine — in National 5 Computing Science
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

National 5's standard algorithms are the specification's three: input validation, a running total within a loop (a count
and an average included) and traversing a 1-D array; the constructs they are built from (assignment, arithmetic and
concatenation, selection with simple and complex conditions, fixed and conditional loops, the predefined functions
round, random and length) are taught as wholes too. The specification puts about 30% of the course assessment's marks at
grade A ("'A' type, primarily in the context-based questions") and about 50% at grade C. Each section of the question
paper opens with short stand-alone questions, "predominantly 'C' mark questions, presented in a clear and concise way,
in a simple and/or familiar context", followed by context-based questions with several parts. Their higher-tariff design
and coding parts "are designed to assess problem solving skills and contain a mixture of more accessible C marks, and
more challenging A marks" (2022 report), with "full marks being accessed by A candidates and some marks being accessed
by C candidates" (2024; the same in 2025, whose higher-tariff problem-solving questions were Q9(b), Q10(b) and Q11(a));
the problem solving they mean is to "apply the standard algorithms to unfamiliar contexts" and "determine which standard
algorithm they need to use" (2024, 2025; 2023 likewise). National 5 draws the line between those two: a part that names
the standard algorithm or describes its steps (validate this input, total these values, find how many) is routine,
however many marks it carries; a design or code part of 4 marks or more that leaves the candidate to work out the
solution from the scenario's own rules (which algorithm, which loop and conditions, what is kept and in what order),
the higher-tariff problem-solving part of a context-based question, is non-routine: its full marks are what "A
candidates" gain (2022, 2024, 2025). This gives about a tenth of the 80 marks a candidate sits, as the other courses of
the bank have (a 4- or 5-mark design or program in most papers, two in some: 2025 Q9(b), Q10(b) and Q11(a) as its
report names them), and on the older papers the parts their reports name as designed or intended to be challenging
besides. Nearly all are in Software design and development; the database and website sections have almost none, their
SQL and HTML written from a description being routine. There is no multiple choice in this course.

Routine (`true`): the course's practised tasks, applied in the question's context. Whatever a kind of question needs
every time it is set is routine, even when the question does not point it out and many candidates miss it.
- Recall: a data type or structure; a design technique, a loop's type or a logical operator named from an example; the
  processor's parts and what they do, the data and address buses; interpreter or compiler from a described effect;
  firewalls and encryption; ways to reduce energy use; a vector object and its attributes, the mantissa and the
  exponent; the types of test data and of error; a validation, an attribute type, a file format for a stated feature
  (animation, transparency, a photograph), the Copyright, Designs and Patents Act, a JavaScript mouse event, a link's
  type or addressing; the predefined function a task needs.
- Data representation: binary and denary converted both ways; the bits a word or a password needs in extended ASCII, or
  the characters a number of bits holds, however the question is asked (2024 Q8, "asked in a different way").
- Reading given code, a design, SQL, HTML and CSS: the value or the output for given inputs, a design followed with test
  inputs (2024 Q10(c)), the input that makes given conditions true, nested and negated ones included (2022 Q6(a)), what
  a line, a construct or a variable does, which line holds an error, the output of an SQL statement on one table (2022
  Q12(a), 2025 Q16(b)), the records an UPDATE or a DELETE changes, a page drawn or described from its HTML and CSS, the
  rule that wins when an ID or a class and an element rule disagree and what is inherited from the body or a div
  included (2022 Q19(a)(i), 2024 Q20(a), 2025 Q21(e), 2026 Q21(a)).
- Code of one statement or a few lines that need no loop or selection built, however many marks: a calculation (2023
  Q8(a), 2024 Q9(b), 2026 Q9(b)), an output joining text and variables, an assignment, a predefined function with its
  parameters (round, 2023 Q10(c), 2024 Q11(e)(i), 2026 Q2; random, 2025 Q7(b), 2026 Q11(f), and as an array's index,
  2023 Q11(d)), a password's input and length (2026 Q8(c)); a line completed in a given algorithm (the end of a
  validation loop, 2019 Q13(e)).
- The standard algorithms and the constructs, designed or written in the question's context, however many marks (3–5 in
  a context-based question) and however few candidates gain them all: input validation for a range, a length, a list of
  allowed values or another input (2022 Q9(b)(i), 2023 Q11(b)(ii), 2024 Q11(a)(i), 2026 Q9(a), and in the
  older papers 2015 Q21(a), 2016 Q16(a), 2017 Q17(a), 2018 Q19(d)); a running total, a count or an average over inputs
  or an array (2022 Q10(c), 2023 Q10(b), 2024 Q9(d), 2026 Q10(b)(ii), 2018 Q17(a)(ii)); code implementing a
  given design, its loop working through an array with a random number (2022 Q8(c)(ii)); a selection or a loop for rules
  the question states (a bag charged for each passenger who wants one, 2022 Q8(b); a score three or more over par
  adjusted, 2023 Q9(c); a status from two scores' thresholds, 2026 Q11(a); a
  fine halved within 14 days, 2024 Q4; a refund of 25%, 2022 Q4(b); ticket prices with a discount for two conditions,
  2018 Q21(a); a discount and a rounded output, 2019 Q13(f); a door opened when a sensor reads empty, 2019 Q16(c)); a
  fixed loop that repeats an input or stores inputs in an array (2016 Q12, 2017 Q19(a)). "Candidates must be prepared to
  apply a standard algorithm to an unfamiliar context" (2022) and "consider how they will adapt the standard algorithm
  they have learned to the context of the question" (2024, 2025): what such a part needs every time it is set.
- Changes to given code of the kinds the course practises, written or described: repeated lines replaced by a loop and
  an array (2022 Q10(c)); separate IFs rewritten as ELSE IF or nested IFs (2024 Q11(c)(ii)); a loop's fixed limit
  replaced by a number the user enters, so that any number of stages is processed (2024 Q11(b)); a program edited to
  pick by a whiteness reading of at least 9 (2021 Q13(c)); an error's type and its correction.
- Analysis: a program's inputs, processes and outputs; a database's or a website's end-user and functional requirements
  from a scenario or users' comments, and why a request is one or the other (2022 Q19(e), "more demanding than
  intended").
- Designs of the usual kinds: a user interface (2022 Q10(a), 2025 Q11(g), 2026 Q10(a)), a wireframe or a navigational
  structure from requirements (2019 Q18(a), "less accessible for C grade candidates than intended"), an
  entity-relationship diagram's keys, attributes and named relationship, a query design, a data dictionary's types,
  sizes and validations.
- SQL written or completed from a description, however many clauses: SELECT with an equi-join, AND and OR conditions and
  ORDER BY on two fields (2022 Q13(b)(ii), 2023 Q14(b)(i), 2024 Q16(c)(i), 2025 Q15(b), 2026 Q16(a)), the ORDER BY of a
  sorted output (2023 Q13, 2024 Q14(a), 2025 Q13), INSERT with the scenario's values (2022 Q14(c), 2023 Q15(b), 2026
  Q15(c)), UPDATE and DELETE (2024 Q14(b), 2025 Q16(c), 2026 Q16(b)); a statement that changes or removes the wrong
  records, explained and rewritten (2018 Q10, 2019 Q17(c), 2023 Q15(c), 2024 Q15(b)–(c), 2026 Q12).
- HTML and CSS written: elements, lists, media with their sources and paths, a hyperlink, a CSS rule for a stated style,
  a class created and applied (2023 Q20(c)).
- An explanation or a description candidates learn, applied to the question's context: why a stage is returned to, why a
  program is compiled, how a bit-mapped graphic or a real number is stored, why encryption, why an array or a data type,
  how indentation or meaningful names make given code readable (2022 Q9(c)(i)), why a primary or a foreign key, why
  referential integrity refuses a record (2023 Q14(c), 2025 Q16(d)), why the UK GDPR applies or does not, why wireframes
  and low-fidelity prototypes are used, why an external style sheet, what a file format offers, how a sound file is made
  smaller.
- Testing and evaluation as the course practises them: test data and test tables, how an SQL statement is tested,
  another test for a website, why an interface, a page or a statement is not fit for purpose, an inefficient step of a
  given design (2021 Q10(b)(iii)), why a range check does not suit scores that take only some values (2019 Q19(c)(i)).

Non-routine (`false`): the part asks for more than a practised task applied.
- A part the reports call designed or intended to be challenging, or testing the A grade criteria, each needing a step
  the question does not lead to: the validation a field has, read from an error message (2017 Q14(d)(ii)); a sort on two
  fields described, in the first course (2017 Q14(e)); why a page does not show the styles its CSS seems to give (2018
  Q18(d)); the output of a query that joins two tables, selects and sorts, written with its headings in order (2019
  Q17(d)(i)); a design that meets a game's four rules, its loop ending when the score reaches 50 or the balls run out,
  the balls counted down and the prize given only at exactly 50 (2019 Q19(b)(ii)); and the three parts of 2025 Q12: ten
  rounds' repeated code made efficient with a loop inside a loop and the round totals kept in an array (a), what a total
  of 180.60 shows about the program's data types and validation (b), why a loop never runs (c).
- Reasoning about given code or a design that needs a step beyond tracing it: why a design grows less efficient as seats
  fill (2022 Q8(c)(iii)); how to correct a design whose averages divide each film's total by every customer (2021
  Q10(c)); why a random choice misses some of the 20 words (2021 Q11(c)(iii)).
- A design or a program of 4 marks or more worked out from the scenario's rules, the question naming no algorithm and
  setting out no steps: a sweatshirt's cost from its message's length, designed (2024 Q10(d)(i)); a booking's discounts
  for each purpose (2025 Q9(b)); the parts the 2025 report names as its higher-tariff problem solving (Q10(b),
  Q11(a)); two standard algorithms combined in one loop, or a condition, a data structure or a step particular to the
  question that it does not lead to.
- Their familiar versions stay routine: one line completing a given validation loop, a calculation inside a given loop,
  the output of a query on one table, a page drawn from its HTML and CSS, a rule the question states written as a
  selection, a learnt explanation applied to the scenario.

The older courses: a part is judged against the course it was set for. The first course (2014–2017) set its Information
System Design and Development content every year (hardware, storage and networks, security risks, the Computer Misuse,
Communications, Data Protection and Copyright Acts, file-size calculations, flat files and linked tables, a website's
navigation, media and interface): those parts are routine for it, a file size from a graphic's dimensions and colour
depth included (2016 Q17(e)(iii): candidates "have grown in confidence in calculation questions"). Its "Using pseudocode
or a programming language of your choice" parts follow the rules above: input validation, a program of inputs,
calculations and outputs (2014 Q16(b)) and a loop that stores inputs (2016 Q12) are routine. Its report names as an
intended A-grade step the second field of a two-field sort described (2017 Q14(e), "intended to be a more challenging
question"); the current course sets the sort every year and many manage it (2023 Q13, 2025 Q13), so it is routine from
2018 on. The revised course (2018–2019) had the current content with all four areas compulsory. For a part these lists
leave borderline, the reports find that most or many candidates manage recall, data representation, reading code and
following a design, code of one statement, query designs, entity-relationship diagrams, SQL written from a description,
CSS rules and navigational structures; only some or a few manage, year after year, reasoning about given code that needs
a step beyond tracing it. A standard algorithm or a stated rule written in context is not borderline: it is routine,
though only some candidates gain its full marks (Challenging, below).

## Challenging — in National 5 Computing Science
Most of the parts the reports find challenging are routine tasks (explanations that must be tied to the question's
context, the purpose of what candidates do in practical work, predefined functions with their parameters, addressing,
CSS classes, referential integrity, SQL insertions), and the higher-tariff problem-solving parts, routine as they are,
are nearly always challenging for their full marks. The part-by-part reports (2022–2025;
courses/n5-computing-science/reports/; part by part: course_reports.json, tools/reports.py) name, for 2022–2024, 13–16
parts a year that only some or a few candidates managed (about a quarter of the parts they name) and 39–44 that most or
many did; 2025's speaks of groups of questions ("the 1-mark questions on computer systems", "the higher tariff
problem-solving questions"). They define "most" as over 70% (70% or more in 2025), "many" 50–69%, "some" 25–49%, "a few"
under 25%. A part's band is for its full marks: "most accessed marks …, but only some … the maximum" makes it
challenging (2024 Q4, Q10(d)(i)), and so does "few achieved 2, 3 or 4 marks" (2024 Q9(d)); a comment only on partial
marks ("most accessed 2 or 3 marks", 2024 Q19(b)(i)) leaves it to its kind, as does a part they do not name. A comment
that some candidates found a part demanding, or that several made an error, means most or many managed it (2025 Q16(c);
2019 Q14(c)–(d)). The older reports (2016–2019, read by hand) use the words undefined: "most" and "the majority" for
many or most, "many could not" and "few" for some or a few, "several" and "a significant number" for a minority's error,
and "candidates either knew … or they did not" (2016) for a fact about half missed. No report for 2014 or 2015 could be
found, there is none for 2021 (no exam) and 2026's is not yet published, and the marking instructions print no item
statistics: those papers' labels rest on the kinds below. How candidates did is not what was intended: some gained full
marks in 2019 Q17(d)(i), "designed to be challenging", and most could not answer 2022 Q19(e), which proved "more
demanding than intended".

Not challenging (`false`): what most or many candidates manage, year after year.
- Data representation: binary and denary converted (2018 Q22(a)(i), 2022 Q1, 2023 Q8(c), 2024 Q2, 2025 Q1(a): most;
  2017 Q15(d), 2019 Q1: the majority), the mantissa and the exponent (2017 Q2, 2019 Q13(d), 2022 Q5, 2023 Q10(a), 2024
  Q6(a), 2025 Q4: most), the bits for a text in ASCII or the characters in a number of bits (2023 Q6(a)(i), 2024 Q8,
  2025 Q1(b): most; 2022 Q9(c)(iii): many), vector objects and their attributes (2018 Q22(b), 2022 Q7, 2023 Q1, 2024
  Q10(d)(ii): most; 2019 Q12: the majority), the graphic representation of a photograph (2025 Q5: most), how a
  bit-mapped graphic is stored in the current papers (2024 Q9(e): most; 2022 Q10(d)(i), 2023 Q9(e): many; though most
  could not in 2019, Q13(b)(i)).
- Computer systems stated: the arithmetic logic unit and registers (2018 Q21(b)(iii), 2022 Q10(b)(i), 2025 Q9(c):
  most; 2022 Q10(b)(ii), 2023 Q6(a)(ii), Q7(b): many; 2019 Q10(b): the majority), the data bus (2018 Q21(b)(iv): most;
  2019 Q16(d)(i): the majority), ways to reduce energy use (2022 Q10(d)(ii), 2023 Q3, 2024 Q6(b), 2025 Q9(d): most),
  encryption and secure transfer (2018 Q6, 2022 Q8(d), 2023 Q2, 2024 Q9(c), 2025 Q11(f): most), the translator for an
  effect described (2022 Q9(d), 2023 Q11(c): many).
- Program knowledge stated or identified: data types (2022 Q3, 2024 Q1: most; 2019 Q13(c): many; 2025 Q7(a): well), an
  array and its data type (2019 Q19(c)(ii), 2023 Q9(d), 2024 Q5(a): most; 2022 Q8(c)(i): many), random or length named
  for a task (2018 Q19(c)(i), 2024 Q5(b): most; 2023 Q6(b): many), a design technique (2017 Q13, 2022 Q9(a)(i), 2023
  Q5, 2024 Q10(a): most; 2019 Q16(a): the majority; 2025 Q8(a): well), a loop's type in a design (2022 Q4(a): most;
  2024 Q10(b): many; 2025 Q8(b): well), a logical operator (2022 Q6(b), 2023 Q10(d)(i), 2024 Q7(a): many; 2025
  Q11(c)(i): well), the type of an error and its correction (2023 Q10(d)(ii): most; 2022 Q9(c)(iv), 2023 Q7(a), 2024
  Q11(c)(i): many), why a stage is returned to (2024 Q3: most; 2022 Q9(a)(ii): many), a technique for readability (2017
  Q19(c)(ii): the majority; 2022 Q9(c)(ii): many; 2016 Q21(d): well).
- Reading and following: what code does with a value (2018 Q4(a), Q14(a), Q14(c), Q21(b)(i): most; 2017 Q7, Q12: the
  majority), a design followed with test inputs (2024 Q10(c)(i): many; (ii): most), why a design need not change (2019
  Q5(c): most), a program's inputs, processes and outputs (2018 Q19(a), 2024 Q9(a): most; 2022 Q8(a), 2023 Q9(a),
  Q11(a): many; 2025 Q10(a): well; though just under half described a second process in 2019, Q13(a)), an interface
  judged unfit (2023 Q9(b): most).
- Code of one statement: an output joining text and a variable (2022 Q2, 2023 Q8(b), 2024 Q11(e)(ii): many), a
  calculation line (2023 Q8(a), 2024 Q9(b): many); test data and test tables (2018 Q19(e), 2023 Q4: most; 2022
  Q9(b)(ii), 2024 Q11(a)(ii): many; 2016 Q15(e)(ii), Q21(c)(i), 2025 Q10(c): well); a user interface designed (2025
  Q11(g): most; 2022 Q10(a): many; 2019 Q3: the majority; though 2018 Q19(b), many were not clear how).
- Databases: a query design (2022 Q13(b)(i), 2023 Q15(a), 2025 Q16(a)(i): most; 2024 Q16(b): most 3 or 4 of 4), an
  entity-relationship diagram (2022 Q13(a), Q14(a)(i), 2025 Q15(a): most; 2023 Q14(a), 2024 Q15(a)(i): many), a
  validation (2022 Q14(a)(ii), 2023 Q12(a), 2024 Q15(a)(ii): most; 2019 Q8(a): the majority), attribute types (2023
  Q12(b): most; 2022 Q11: many), SELECT with a join (2022 Q13(b)(ii), 2023 Q14(b)(i), 2025 Q15(b): many), ORDER BY on
  two fields (2023 Q13, 2025 Q13: many; the second field was the trap in 2017 Q14(e) and 2019 Q4), DELETE and UPDATE
  (2018 Q10(b), 2019 Q17(c)(ii), 2022 Q14(d), 2023 Q15(c)(ii): most; 2023 Q14(b)(ii), 2024 Q14(b): many), why a
  statement changes the wrong records or is unfit (2018 Q10(a), 2019 Q8(b), 2024 Q15(b): most; 2023 Q15(c)(i): many;
  2019 Q17(c)(i): the majority), a foreign key's purpose (2024 Q16(a): most), the UK GDPR (2019 Q14(d), 2025 Q15(c):
  most; 2022 Q14(b), 2024 Q13: many), a one-table query's output (2022 Q12(a), 2025 Q16(b): many).
- Websites: a navigational structure (2018 Q18(a), 2024 Q17, 2025 Q21(a): most; 2023 Q20(b): many; 2017 Q20(d): the
  majority; 2019 Q18(a): most, though candidates scored 0 or 4), a wireframe completed (2024 Q18: most), a page judged
  unfit for its requirements (2022 Q17, 2023 Q16(a), 2025 Q21(d)(i): most; 2018 Q2: well), a file format for
  animation, transparency or photographs (2018 Q1, Q18(c), 2023 Q17(a): most; 2024 Q19(a), 2025 Q20(a): many),
  JavaScript and its mouse events (2018 Q9, 2022 Q19(c), 2023 Q19(c), 2024 Q20(c): most; 2025 Q17: many; 2019
  Q15(c)(i): the majority), the Copyright, Designs and Patents Act applied (2018 Q13, 2024 Q20(d): most; 2023 Q17(b),
  2025 Q21(d)(ii): many), a CSS rule (2022 Q18(b)(ii), 2025 Q21(b): many; 2024 Q19(b)(i): most 2 or 3 of 3), styles
  read from HTML and CSS (2022 Q18(b)(i): most; 2024 Q20(a), 2025 Q21(e): many), a page drawn (2024 Q20(b): most; 2022
  Q19(a)(i): many; 2019 Q9: the majority), media code with its path (2023 Q19(b)(i): most; 2022 Q18(c): many),
  internal and external links told apart (2022 Q16, 2023 Q16(b): most; 2017 Q1: the majority), a functional
  requirement from feedback (2024 Q19(d), 2025 Q19: many), website tests (2018 Q8, Q18(g): most).

Challenging (`true`): the kinds of task the reports find only some or a few candidates manage, year after year.
- The higher-tariff design and coding parts, for their full marks ("many candidates still struggle to apply
  problem-solving skills and provide a solution to the problem given", 2025):
  - input validation fitted to the context (2016 Q16(a); 2017 Q17(a): "they could state the input validation standard
    algorithm but they could not apply it to the problem"; 2022 Q9(b)(i), 2024 Q11(a)(i): only some; 2023 Q11(b)(ii):
    many could not; 2025 Q10(b): most some marks; even 2018 Q19(d), where most had a solution, some asked for the
    input once more without a conditional loop): an IF statement instead of a conditional loop is the commonest fault
    (2024, and every assignment report since 2023);
  - a running total over an array or inputs (2018 Q17(a)(ii): several without "a running total within a loop"; 2022
    Q10(c): few used an array with its index inside the loop; 2023 Q10(b): many could not; 2024 Q9(d): few gained 2 or
    more of 4, the paper's highest no-response rate; 2025 Q11(a): most some marks), and the algorithm identified in
    code (2019 Q7(b): few);
  - a design or code from the scenario's rules (2018 Q21(a): most about half the marks, the conditions "2 or more" (>=)
    and "more than 2" (>2) missed; 2022 Q8(b): only some full marks; 2023 Q9(c): many could not; 2024 Q4 and
    Q10(d)(i): only some full marks; 2019 Q16(c): most only the loop and the door) and code from a design that uses
    random with an array (2022 Q8(c)(ii): very few). An answer given as a design where code is asked gains nothing
    (2022, 2024).
- Predefined functions with their parameters: round to a number of places (2017 Q19(b)(iv): unsure which function;
  2018 Q7: could not give the parameters; 2023 Q10(c): most could not apply it; 2024 Q11(e)(i): only some), random
  with its range and an array (2016 Q16(d): a few full marks; 2023 Q11(d): most could not apply it), why a predefined
  function is used (2018 Q19(c)(ii): many could not explain). Naming the function alone is not challenging.
- An explanation that must be tied to the given code or scenario rather than recited ("apply their knowledge to the
  context of the question", every report from 2017; "describe" and "explain" answers "tend to be poorly expressed, do
  not use the appropriate technical language or fail to relate to the context of the question", 2025): what
  indentation shows in the given code (2017 Q19(c)(i); 2022 Q9(c)(i): few, answering about loops), what a Boolean
  variable does in the code (2024 Q7(b): only some, answering about the toothbrush), why integers suit the scenario
  (2017 Q15(a): few), concatenation described or seen to be needed (2016 Q19(c); 2017 Q19(b); 2025 Q6), an iterative
  approach described in a situation (2025 Q2), the changes for any number of stages (2024 Q11(b): only some), why a
  design grows less efficient (2022 Q8(c)(iii): few in computing terms), what an output or a loop shows is wrong (2025
  Q12(a)–(c)), why a range check is unsuitable (2019 Q19(c)(i): few), what makes the given image's file large (2022
  Q18(d)(ii): most could not).
- The purpose of what candidates do in practical work ("not all candidates understand or can explain why they carry out
  practical work", 2018): why a primary key (2018 Q5: many unclear, explaining the foreign key), the purpose of a data
  dictionary (2018 Q23(b)(i): the majority could not), why low-fidelity prototypes (2018 Q12: many could not; 2022
  Q18(a)(ii): few gave a second reason; though 2023 Q20(a), many), why a conditional loop (2018 Q15: many could not),
  why a program is compiled (2018 Q17(b): many struggled; 2019 Q16(e): the majority could not), why a style sheet is
  linked on every page or an external sheet used (2019 Q15(c)(iii), 2023 Q18: many could not), how an expected output
  shows a statement works (2019 Q17(d)(ii): fewer than half; 2022 Q12(b): most could not; though 2024 Q16(c)(ii),
  many).
- Referential integrity explained, not named (2023 Q14(c): most could not, answering "referential integrity"; 2024
  Q16(d): very few; though 2025 Q16(d), many).
- Addressing: the type of addressing in a hyperlink, and relative and absolute told apart (2016 Q17(d)(ii); 2017
  Q16(d)(i); 2018 Q18(f)(ii): many did not know; 2019 Q18(c): few saw that an external link needs an absolute address;
  2024 Q19(b)(ii): only some; 2025 Q18); a file's relative path from the folder structure in the older papers (2019
  Q18(d)(ii): the majority missed the location), though many or most manage it now (2022 Q18(c), 2023 Q19(b)(i)).
- CSS beyond one rule: a class written and applied in the HTML (2023 Q20(c): many could not), a page drawn where an
  inline style, an ID, an element rule and an enclosing div compete (2023 Q19(d): many could not), why a class keeps a
  div from the colour a rule gives every div (2018 Q18(d)), the type of a selector (2019 Q18(b)(i): a few).
- Requirements told apart: end-user and functional requirements (2023 Q19(a): many could not identify a functional
  requirement; 2022 Q19(e): most could not say why a request is an end-user requirement; the same confusion in 2019
  Q14(a) and Q15(a) and in every assignment report, 2018–2025).
- Media explained: a sound file made smaller by its sampling rate, not its length (2017 Q20(b); 2023 Q19(b)(ii): most
  could not; 2025 Q21(c)(i)), though 2018 Q3 went well; two file formats' advantages over each other (2019 Q15(b)(ii):
  many could not).
- Names and terms that must be exact: the Copyright, Designs and Patents Act in full, not abbreviated (2022 Q19(d): most
  could not); a low-fidelity prototype, not a wireframe (2022 Q18(a)(i): most called it a wireframe); the control unit
  for transferring instructions (2024 Q10(e): only a few, against many for the ALU); the interpreter for code
  "translated during execution" (2024 Q11(d): only some); a character for a single letter (2016 Q16(b); 2023
  Q11(b)(i): many could not); text for a phone number (2024 Q12: only some).
- SQL that turns on the data: an INSERT whose values come from several places in the scenario, a foreign key and a date
  among them (2023 Q15(b): most could not), a correct UPDATE once its fault is explained (2024 Q15(c): only some), a
  SELECT whose OR sits beside a join (2024 Q16(c)(i): only a few full marks), the output of a two-table query sorted,
  with its headings (2019 Q17(d)(i): candidates scored 0 or 4–5), a query design's fields and criteria in 2019 (Q17(b):
  often wrong), DELETE removing whole records, not values (2018 Q16: many said only the competitor).
- A question that looks like a familiar one but asks something else: the input that makes code display a message,
  through nested conditions with NOT (2022 Q6(a): many could not), the purpose of a variable in the code rather than of
  the device, a test the question has not already named (2024 Q20(e): only some, repeating navigation and media), a
  validation read from an error message rather than chosen (2017 Q14(d)(ii)), a prototype taken for a wireframe.
- The first course's Information System Design and Development, where its reports found difficulty: interfaces (2016
  Q20(c)(ii), 2017 Q9: the majority could not, confusing them with the human-computer interface), linked tables'
  advantages over flat files (2017 Q14(c)), a navigation structure named and a design notation for page layout (2016
  Q17(a)–(b)), the hardware to reach the internet (2017 Q20(c)(i)), solid state's advantages beyond portability (2017
  Q18(f)(i)), disposal's environmental impact (2017 Q18(f)(ii)), the Data Protection Act applied (2017 Q14(b)(ii)), the
  Computer Misuse and Communications Acts (2016 Q18(b)–(c): "either knew … or they did not"). Its hardware devices,
  compatibility, security suites, identity theft, types of user, browser features, cloud storage, phishing and
  file-size calculations (2016 Q17(e)(iii); 2017 Q16(d)(ii): the majority some marks) went well.
- A standard task that went badly in an older year and well since is not challenging by its kind: the loop's type in a
  design (2019 Q5(a): the majority could not), the total a design displays (2019 Q5(b)), the logical operator (2018
  Q14(b), 2019 Q19(a): fewer than half), bit-mapped storage (2019 Q13(b)(i)) and vector graphics' objects (2017 Q4):
  all managed by most or many in 2022–2025.

Costing some candidates a mark, not challenging alone: working shown without the final answer (2017 Q12, 2019 Q5(b));
an instruction above a question not read (2022 Q14(a)); a field misread from a sorted output (2019 Q4); the same reason
given twice (2018 Q18(c)); a rote description not related to the scenario (2019 Q14(c)–(d)); an UPDATE's structure or
its second value (2025 Q16(c): some found it demanding); a one-word answer such as "faster" to "describe" or "explain"
(2017); variable names or data structures the question gives not used (2022, 2023).
