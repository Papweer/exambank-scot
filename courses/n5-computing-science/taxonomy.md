# National 5 Computing Science: classification vocabulary

The course's own vocabulary for the classification: its topics. The fields themselves are defined for every course in
`shared/classification/fields.md`, and the kinds of task are the computing family's
(`shared/classification/kinds/computing.md`); `docs/courses/classification.md` says how a course is classified. The
course has no relationships sheet, so a part's relationships are always empty. Use the codes exactly.

## Topics
A part's topic is the content its marks test (`SDD`, `CS`, `DDD`, `WDD`). The course has no skills codes, so a part's
skills are always empty: the specification's skills (analysis, design, implementation, testing, evaluation) are content
here, topics in each area; the kind of task says what the candidate does. A question's unit is the unit with most of its
marks.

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
- `SDD.development` — Development process and analysis
- `SDD.design` — Design techniques
- `SDD.interface` — User-interface design
- `SDD.data_types` — Data types and structures
- `SDD.expressions` — Assignment, arithmetic and concatenation
- `SDD.selection` — Selection and logical operators
- `SDD.loops` — Fixed and conditional loops
- `SDD.functions` — Predefined functions
- `SDD.input_validation` — Input validation
- `SDD.running_total` — Running total within a loop
- `SDD.testing` — Testing
- `SDD.evaluation` — Evaluation

### CS — Computer systems
- `CS.binary` — Binary integers
- `CS.floating_point` — Floating-point representation
- `CS.text` — Text
- `CS.graphics` — Vector and bit-mapped graphics
- `CS.architecture` — Computer architecture
- `CS.translators` — Translators
- `CS.environment` — Environmental impact
- `CS.security` — Security precautions

### DDD — Database design and development
- `DDD.analysis` — Database analysis
- `DDD.gdpr` — UK GDPR
- `DDD.erd` — Entity-relationship diagrams and keys
- `DDD.data_dictionary` — Data dictionary and validation
- `DDD.query_design` — Query design
- `DDD.select` — SQL SELECT
- `DDD.modify` — SQL INSERT, UPDATE and DELETE
- `DDD.integrity` — Referential integrity
- `DDD.testing` — Database testing

### WDD — Web design and development
- `WDD.analysis` — Website analysis
- `WDD.structure` — Website structure
- `WDD.wireframes` — Wireframes and prototypes
- `WDD.copyright` — Copyright, Designs and Patents Act 1988
- `WDD.media` — Media file formats and file size
- `WDD.html` — HTML
- `WDD.hyperlinks` — Hyperlinks and addressing
- `WDD.css` — Cascading Style Sheets
- `WDD.javascript` — JavaScript events
- `WDD.testing` — Website testing

### OFF — Old course topics
Not on the current course: content the first National 5 course (the 2014–2017 papers, units Software Design and
Development and Information System Design and Development) had and the current course dropped. The 2018 and 2019 papers
were set for the current content.
- `OFF.hardware` — Hardware
- `OFF.networks` — Networks and the internet
- `OFF.security` — Security risks and other precautions
- `OFF.legislation` — Other laws
- `OFF.environment` — Disposal of equipment
- `OFF.information_systems` — Information systems
- `OFF.file_size` — File-size and storage calculations
- `OFF.databases` — Flat-file databases
- `OFF.other` — Other topics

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
