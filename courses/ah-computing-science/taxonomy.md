# Advanced Higher Computing Science: classification vocabulary

The course's own vocabulary for the classification: its topics, and what routine and challenging look like in it. The
fields themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are the
computing family's (`shared/classification/kinds/computing.md`); `docs/courses/classification.md` says how a course is
classified. Computing has no relationships sheet: every part's relationships are `[]`. Use the codes exactly.

## Topics
A part's topic is the content its marks test, from the three areas of study (`SDD`, `DDD`, `WDD`); its skills are the
`SKILLS` topics (the analysis, testing and evaluation the specification sets out once for all three areas) it also
tests, and its topic too when it tests nothing else, as most parts on requirements, feasibility, testing and
maintenance do. A question's unit is the content unit with most of its marks, `SKILLS` only when it has no content
topic.

The marks decide, not the section or the scenario:
- SQL is the database area's wherever it is written or read: a query in the web section (an INSERT, 2024 Q11(c)(iii);
  an UPDATE, 2025 Q10(b)(v); a COUNT, 2026 Q8(d)(ii)) takes its `DDD` topic. PHP that connects to the database,
  executes a query and handles its results is `WDD.php_database`, even when it carries the SQL string; an HTML form in
  the database section (2024 Q8(g), 2025 Q7(d)(i)) is `WDD.forms`. A program that is not PHP connecting to a database
  server to read a table into an array of records or to update a record is `SDD.db_connect` (2024 Q6(a), 2016 Q4(b));
  code asked for in "a server-side scripting language" is PHP, `WDD`'s.
- A standard algorithm (binary search, insertion sort, bubble sort) takes its own topic whether it is traced,
  completed, coded or designed, and whatever it is applied to: an array of records by a field, a 2-D array by a
  column, an array of objects through its getters. Any other algorithm on a structure (a count, a total or an average,
  a maximum, unique values extracted, a search with a loop, random placement, a structure initialised or rows moved)
  takes the structure's topic (`SDD.two_d_arrays`, `SDD.records`, `SDD.arrays_of_objects`), as does a declaration of
  one. A 2-D array of records is `SDD.two_d_arrays`.
- Object-oriented code: a class, its properties and their types, its constructor, getters, setters and other
  methods, an object instantiated and the values it is given, encapsulation, the output of method calls and a UML class
  diagram read or completed are `SDD.classes`; a subclass declared (INHERITS … WITH), what it inherits, overriding,
  polymorphism and which methods an element of a superclass array can call are `SDD.inheritance`; an array of objects
  declared, an object assigned to an element, or the array traversed calling each object's methods is
  `SDD.arrays_of_objects`. A sort of an array of objects is the sort's topic.
- A linked list is `SDD.linked_lists` whatever it holds or implements (a queue of customers, 2023 Q2; a stack of
  medal winners, 2016 Q3(d)(ii)), and so is a linked list compared with an array; a stack's or a queue's own operations
  (push and pop, adding at the rear and removing from the front, overflow, LIFO and FIFO) are `OFF.stacks_queues`.
- SQL topics: the tabular query design (fields, tables, search criteria, grouping, having, sort order) is
  `DDD.query_design` whatever operators fill it, an inner query included; a subquery written, completed with the
  operator that links it to the outer query (ANY, IN, EXISTS, NOT EXISTS), explained or its output stated is
  `DDD.subqueries`, and a part that needs a subquery and a plain condition too; a condition with IN, NOT or BETWEEN on
  a list or a range, GROUP BY with HAVING and the rest of a SELECT are `DDD.select`; the expected output of a query in
  a test plan is the query's topic. A field's type and size is `DDD.data_dictionary` in a data dictionary and
  `DDD.create_tables` in a CREATE statement.
- Analysis, testing and evaluation take their `SKILLS` topic in any section. Project management (a Gantt chart drawn,
  or its use for scheduling, resources and efficiency judged) is `SKILLS.planning`. A legal question asked as a
  feasibility study (personal data and data protection law, 2022 Q8(a)(i)) is `SKILLS.feasibility`; legal, ethical,
  social, economic or environmental implications asked for their own sake (intellectual property and copyright,
  consent for marketing, servers' carbon emissions, driverless cars' decisions) are `OFF.implications`. Evidence that a
  sort, a search or a query works (the data before and after, expected against actual output, a breakpoint) is
  `SKILLS.testing`.
- Wireframes and low-fidelity prototypes are `WDD.wireframes`, a program's user interface's included. A server-side
  process in pseudocode (designed, completed, its purpose or a problem in it described) is `WDD.server_processes`,
  unless the marks are for the mysqli functions (`WDD.php_database`) or for an SQL statement (its `DDD` topic).

Kinds in this course: the family's kinds, a part that fits two taking the first of code, design, testing, trace,
analysis, calculation, explanation and recall. Code written or completed is `code`, and so is a fix or a change to given
code, written as code or described in words (how given code could be made more efficient included); a design notation
drawn or completed is `design`, and so is a given design corrected or changed, in its notation or in words. Evaluating
given code or a design (its fitness for purpose, efficiency, robustness, readability) is `testing`, as are test data, a
test table or plan, the type of testing or of an error, and a debugging technique named or described. Working through
given code, a query, a design or a page (what it outputs or does, the values of its variables, which line holds an
error), or applying a standard algorithm by hand to given data, is `trace`. Analysis of a scenario (its inputs,
processes and outputs, its end-user and functional requirements, its purpose, scope and boundaries) is `analysis`.

In Advanced Higher: writing or completing code in any language, the reference language, SQL, HTML, CSS or PHP is `code`
(a declaration, a class's first line, a method, a line of a sort, a CREATE statement or a constraint, a query or a
clause, a form tag, a media query, a mysqli call, a given line rewritten correctly), and so is a change to given code
described in words; a design or its missing steps in pseudocode, an entity-relationship diagram, a data dictionary's
rows, a query design, a UML class or use case diagram, a wireframe or a Gantt chart drawn or completed is `design`, and
so are the errors in a given design found and corrected in it (a binary search's, 2025 Q2(c)); the type of testing a
scenario shows, how personas and test cases are used, the evidence that a sort works and whether a solution is fit for
purpose are `testing`; working through given code, a query, a design or a structure is `trace`: a sort's iteration or
pass, a binary search's comparisons, a linked list's pointers after a change, the output of method calls or of a query
on given data, what a given line does in the course's terms (an instantiation, an override, an EXISTS), why a given line
cannot run; a problem's purpose, inputs, processes and outputs, its end-user and functional requirements told apart
(2022 Q5(a)(i)), its scope, boundaries and constraints (2016 Q2(a)) are `analysis`; the most comparisons a binary search
needs is `calculation`; why a structure, a type of list, an operator, a key, a session or a method suits the situation,
a type of feasibility or maintenance with its reason, and two operators compared are `explanation`; a term, an operator
or a type named with no reason asked is `recall`.

The current course is the Advanced Higher Computing Science specification in force since session 2019–20, first
examined in 2022 (no exams in 2020 or 2021), with the modifications of 2021–22 kept since (the 2023 report: computer
systems removed; Section 2 or Section 3 chosen; the paper cut from 80 marks to 55 in 2 hours). Its 2022–2026 papers
have Section 1, Software design and development (35 marks), then Section 2, Database design and development, or
Section 3, Web design and development (20 marks each), numbered straight through; the two options often set the same
or a parallel question (2022 Q8(a), (f) and Q11(a), (f); 2025 Q5 and Q8). The 2022 and 2023 papers ("modified") had
no integration between the options; from 2024 each option's database-driven website question needs some of the other
option (HTML forms in Section 2, SQL queries in Section 3). The specification's edition of September 2026 (version
5.0), valid from 2026–27, keeps the same paper. The CfE AH papers (2016–2019: 60 marks in 2 hours, every question
compulsory, four long scenario questions each mixing programming, databases and the web) were set for the first CfE
course (units Software Design and Development and Information System Design and Development): most of their content
is the current course's; their stacks and queues, recursion, quicksort, concurrent programming, development
methodologies, big data and the legal, ethical, social and environmental implications of computing are not (`OFF`).

### SDD — Software design and development
- `SDD.two_d_arrays` — 2-D arrays (declared with their dimensions and data type in a language of the candidate's choice, 2-D arrays of records included; an element assigned or read by its row and column; traversed with nested loops; algorithms on a grid or a table: a board initialised, an item found and moved, random empty cells filled, neighbours or clusters counted, a seat found and priced, positions numbered along a path; which element holds a given square)
- `SDD.records` — Records and parallel arrays (Records, arrays of records and parallel 1-D arrays (a record structure defined with its fields' types; an array of records declared with its size; fields reached by index and name; parallel arrays kept in step; an array of records chosen over a 2-D array for mixed types; algorithms on them: unique values extracted, totals and averages for each group, a record matched with an earlier one, rows moved to make room, random selection without repeats))
- `SDD.arrays_of_objects` — Arrays of objects (an array of a class's objects declared with its size, an object assigned to an element, the array traversed calling each object's methods: a count, a total or an average of what its getters return, the objects that meet a condition displayed)
- `SDD.linked_lists` — Linked lists (single and double: nodes holding data and pointers, the head, the tail, null; a node added, inserted or removed, the list sorted, each node's pointer and the head's value after a change; traversal from the head; a single or a double list chosen for a use and justified; linked lists compared with arrays: dynamic size, no contiguous memory, no direct access by index)
- `SDD.binary_search` — Binary search (low, high and middle, the loop's complex condition, the comparison and the updates; why the list must be sorted on the field searched; the comparisons made for a target, the most needed for a list's size; errors in a given design found and corrected; designed or coded on an array of records, a 2-D array or an array of objects, the found element's details used)
- `SDD.insertion_sort` — Insertion sort (the list after an iteration, each comparison, move and insertion traced; the outer fixed loop from the second element, the inner loop's complex condition, larger values moved up and the current one inserted; ascending or descending order; completed, coded or designed on an array of records by a field, a 2-D array moving whole rows, or an array of objects through getters; told apart from bubble sort)
- `SDD.bubble_sort` — Bubble sort (the list after a pass, each comparison and swap traced; passes controlled by a swapped flag and a shrinking range; the comparison for ascending or descending order, a swap through a temporary variable; completed, coded or designed on an array of records, a 2-D array or an array of objects through getters; the first items displayed after the sort)
- `SDD.classes` — Classes and objects (a class's properties with their types, its methods and its constructor with default values; instantiation explained, the values it assigns to each instance variable; getters, setters and other methods written as procedures or functions using the class's own properties and methods; encapsulation: private properties reached only through methods, why a statement that reads or sets one fails; the output of a sequence of method calls; UML class diagrams read, drawn or completed with types, visibility and methods)
- `SDD.inheritance` — Inheritance and polymorphism (superclasses and subclasses in a UML class diagram; a subclass declared with INHERITS … WITH and its added properties with their types; what a subclass inherits; overriding a method and why, in the scenario's terms; polymorphism: an array of a superclass type holding subclass objects, the version of a method each object runs, why an element of that array cannot call a method only its subclass has and how the object could be reached instead; a class whose objects are all of its subclasses; how a new feature fits the hierarchy)
- `SDD.db_connect` — Connecting to a database (Connecting to a database from a program (opening and closing the connection to a database server, executing an SQL query and placing or formatting the results: a table read into an array of records, a record updated from a program; designed in pseudocode or coded in a language that is not PHP))
- `SDD.design` — Top-level design and refinement (a program's top-level design with its modules and the data flow between them, IN and OUT parameters; a step refined into its own steps; structure diagrams and pseudocode designs read and explained; the data structures a design declares)

### DDD — Database design and development
- `DDD.er_diagrams` — Entity-relationship diagrams (three or more entities: strong and weak entities and why each is so, relationship names, one-to-many cardinality, mandatory and optional participation on both sides from the scenario's rules or from an entity-occurrence diagram; drawn, completed or described)
- `DDD.keys` — Keys and surrogate keys (primary, foreign and compound keys; the problems of a key built from data that can change or repeat; a surrogate key: what it replaces and its benefits in the scenario — never changing, unique by auto increment, simpler and faster joins, easier reference to historical data, a record allowed to repeat what a compound key forbade)
- `DDD.data_dictionary` — Data dictionaries (entity, attribute, primary and foreign keys, type: varchar, integer, float, date, time; size, required, validation: presence check, restricted choice, field length, range; completed or read; the effect of the types and sizes chosen on implementation and testing)
- `DDD.create_tables` — Creating and dropping tables (CREATE DATABASE and CREATE TABLE to match a design: types and sizes, NOT NULL, AUTO_INCREMENT, PRIMARY KEY, FOREIGN KEY … REFERENCES, CHECK with IN or a range; a statement that is not fit for purpose corrected; DROP TABLE and DROP DATABASE, and what a related table's mandatory participation does to a DROP)
- `DDD.query_design` — Query design (fields and calculations, tables and queries, search criteria, grouping, having and sort order, an inner query; a design completed with Advanced Higher operators, or its faults found and corrected: an aggregate in the search criteria rather than in having, a field the tables do not hold)
- `DDD.select` — SELECT queries (joins on keys; conditions with the Advanced Higher operators IN, NOT and BETWEEN, and AND, OR, comparisons and LIKE; COUNT, SUM, MAX, MIN and AVG; GROUP BY and HAVING; ORDER BY and why the order matters; aliases; queries written, completed, rewritten with Advanced Higher operators, explained, or their output on given data stated)
- `DDD.subqueries` — Subqueries (a SELECT inside a WHERE clause, linked by ANY, IN, NOT IN, EXISTS or NOT EXISTS or compared with its single value; written, completed or explained: what the subquery returns and how the outer query uses it; the output of each on given data; ANY and EXISTS compared; EXISTS used to check a record before an UPDATE)
- `DDD.dml` — INSERT, UPDATE and DELETE (records added with a field list matching the values, an auto-incremented key left out; records changed with SET and WHERE; records deleted; in any section, executed from PHP or a program, the statement's own marks)

### WDD — Web design and development
- `WDD.wireframes` — Wireframes and prototypes (Wireframes, prototypes and navigation (wireframes showing visual layout, navigation, consistency, inputs, validation, underlying processes and outputs, read or completed, a program's user interface included; low-fidelity prototypes made from wireframes; a site's navigation structure, its links and redirects, the data passed between its pages))
- `WDD.media_queries` — CSS media queries (@media screen and @media print, max-width; what a rule does below, at and above its width; a layout for A4 paper adapted from a screen layout: hidden images, background colour, font sizes; a media query written for a mobile layout)
- `WDD.forms` — HTML forms and form data (a form's action and method, GET or POST and when each suits; input types text, number, password, radio and submit, textarea, a select element with options, their name and value attributes; required and length or range validation; a drop-down list's options generated from a PHP array; form data assigned to server-side variables with $_GET or $_POST by the elements' names)
- `WDD.tables` — HTML tables (table, tr, th and td; a row of headings or of data written, echoed by PHP with each record's fields concatenated)
- `WDD.server_processes` — Server-side processing (PHP assignment, selection and repetition with local and global variables; designs of server-side processes in pseudocode or structure diagrams read, completed or written: query results processed row by row, points allocated, a maximum found, records updated by rules, results displayed with gaps; a design's purpose described or a problem in it found; a complex loop condition explained)
- `WDD.php_database` — PHP database functions (mysqli_connect with server, user, password and database in that order, die, mysqli_close; mysqli_query with the connection and the query; mysqli_fetch_array in a loop; mysqli_num_rows to check for results; fields echoed; errors in their use found and corrected; query results turned into HTML, such as a drop-down list's options)
- `WDD.sessions` — Sessions (session_start and session_destroy, $_SESSION variables: data kept across three or more pages, a login and the logged-in user's details, a value from one page shown or used in a query on a later one; why $_GET or $_POST is enough between two pages)

### SKILLS — Analysis, testing and evaluation
Cross-cutting: the specification's analysis, testing and evaluation, set out once for all three areas and asked in
every section (the question paper brief: analysis 3–8, testing 2–8 and evaluation 0–5 of the 55 marks, beside design
and implementation). A part on one of them usually tests nothing else and takes it as its topic too; a part whose marks
test an area's content beside it has both (the impact of a data dictionary's types on testing, 2026 Q6(a)). Design and
implementation are each area's content and have no skills code; neither has problem solving, which the routine label
measures, nor integration, which the part's topic shows (an HTML form in Section 2 is `WDD`'s, an SQL query in
Section 3 `DDD`'s).
- `SKILLS.requirements` — Requirements (a problem's purpose, inputs, processes and outputs; end-user and functional requirements told apart and stated for a scenario, functional ones about its processing and data; scope, boundaries and constraints; requirement specifications)
- `SKILLS.feasibility` — Feasibility studies and user surveys (economic, time, legal and technical feasibility: the type a scenario shows, named and justified, and why one must be considered before development; user surveys: their uses at analysis, their benefits to developers and to users)
- `SKILLS.planning` — Project planning (scheduling, resources and Gantt charts: a Gantt chart drawn with durations and concurrent tasks, or claims about its use for efficiency, deadlines and resources judged from the chart shown)
- `SKILLS.use_case` — UML use case diagrams (actors, an external database among them, use cases, associations, include and extend relationships, generalisation between actors; drawn from a description, completed, read, or their errors found)
- `SKILLS.testing` — Testing (component testing with stubs and drivers, integrative testing, usability testing based on prototypes, final testing and end-user testing: which one a scenario shows, who carries it out, when and why; personas and test cases and how the development team adopts them; the evidence that a sort, a search or a query works; normal, extreme and exceptional test data)
- `SKILLS.maintenance` — Maintenance (perfective, corrective and adaptive: the type a change needs, named and justified from the scenario; who pays for it)
- `SKILLS.evaluation` — Evaluation (fitness for purpose judged against the requirements and the evidence given; robustness; efficiency; usability of a program's or a page's interface, a design's suitability for a device; accuracy of output)

### OFF — Old course topics
Not on the current course: content the first CfE AH course (the 2016–2019 papers) had and the current course dropped.
- `OFF.stacks_queues` — Stacks and queues (push and pop, adding at the rear and removing from the front, their pointers, overflow and underflow, LIFO and FIFO; a stack or a queue chosen or rejected for a use; implemented as a 1-D array; a linked list that implements one is `SDD.linked_lists`)
- `OFF.recursion` — Recursion (a recursive subprogram named, traced and explained; its base case and why it is needed; the call stack's role)
- `OFF.quicksort` — Quicksort (pivots and sub-arrays traced; its efficiency against a bubble sort for a large list)
- `OFF.concurrency` — Concurrent programming (multiple threads: their benefit to a program's responsiveness, and the problems they can cause, such as two threads booking the same seat)
- `OFF.methodologies` — Development methodologies (iterative prototyping, rapid application development and agile methods named, and their benefits)
- `OFF.implications` — Legal, ethical, social, economic and environmental implications (intellectual property rights, copyright, design right and trademarks, a licence to users' images; consent and data protection in marketing; the energy and carbon emissions of servers and cloud services; the ethics and social effects of intelligent systems such as driverless vehicles; a legal question asked as a feasibility study is `SKILLS.feasibility`)
- `OFF.big_data` — Big data and analytics (sources of big data and the benefit or the implication of analysing it for an organisation)
- `OFF.other` — Other topics (anything else not on the current course; the question's note says what)

Still on the current course, though they may look old: 2-D arrays, arrays of records and arrays of objects and the
standard algorithms on them; a linked list that implements a stack (2016 Q3(d)(ii)) or that a stack would be built
from (2018 Q1(c)(ii)); a linked list traversed and written to a file (2017 Q4(c)); classes, inheritance,
encapsulation and polymorphism; a database updated or read from a program (2016 Q4(b)); PHP written with the older
mysql_ functions (2016 Q1(c)(ii), 2018 Q4(a)(ii)), answered with mysqli today; HTML forms, CREATE TABLE, SELECT with
aggregate functions and GROUP BY, INSERT and UPDATE; data dictionaries (2017 Q2(a)); use case diagrams (2016 Q1(a),
2019 Q4(a)); a Gantt chart (2017 Q1(a)); scope and constraints (2016 Q2(a)); user surveys (2017 Q4(a)); component
testing with stubs and drivers (2017 Q3(c)); usability testing with a test case (2016 Q2(b)(ii)); beta testing by the
users, the current course's end-user testing (2019 Q3(d)); perfective and adaptive maintenance (2018 Q3(e)(i), 2019
Q4(f)); two interface designs judged for a smartphone, an evaluation of usability (2016 Q1(b)(i)).

## Routine or non-routine — in Advanced Higher Computing Science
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

Advanced Higher's standard algorithms are binary search, insertion sort and bubble sort, on arrays of records, 2-D
arrays and arrays of objects, with Higher's (linear search, minimum and maximum, count occurrences, running totals,
input validation) on the same structures; linked lists, classes and objects, inheritance and polymorphism, a database
reached from a program or from PHP, and sessions are taught as wholes too, as the CfE course's stacks and queues,
recursion and quicksort were for it. The specification puts about 30% of the question paper's marks at grade A ("'A'
type (primarily in context-based questions)") and about 50% at grade C, and describes the paper: each section begins
with short stand-alone questions, "predominantly 'C' mark questions … in a simple and/or familiar context", followed by
"more challenging, context-based questions with multiple subparts" with both kinds of mark, some "designed to be more
challenging and feature higher-order Advanced Higher concepts, such as the integration of technologies or understanding
and/or designing solutions to complex, unfamiliar problems". The reports say the same every year ("the C-level questions
at the start of each section … before tackling the more demanding problem-solving questions that followed") and name the
unseen ones: "problem-solving questions with challenging, unseen programming tasks" (2022 Q5(a)(iii), (b), (c)),
questions that "required them to design algorithms for unseen tasks and processes" (2023 Q5(a)(i), (a)(iii), (b); 2024
Q6). So non-routine parts are mostly the designs and code for an unseen process in Section 1's last question, with a few
steps or insights particular to a question: about a seventh of the 55 marks a candidate sits on the 2022–2026 papers,
from 2 (2026) to 13 (2023, about a quarter: its three named unseen designs), 11 in 2022 and 6–8 in 2024 and 2025, and
about 5 of 60 on the 2017 and 2018 CfE papers, fewer on 2016's and 2019's. Most of the other grade A marks are in long
tasks the course practises (a standard algorithm written in full on an Advanced Higher structure, an entity-relationship
diagram, a class explained in its terms, the integration of technologies the specification lists), which stay routine.
Every question has a new scenario (a game, a booking system, a sensor network): a scenario alone does not make a part
non-routine.

Routine (`true`): the standard method, applied as the course practises it. Whatever a kind of question needs every time
it is set is routine, even when the question does not point it out and many candidates miss it.
- Terms and explanations the course teaches, applied to the question's scenario as it asks ("by referring to the UML
  class diagram", "with reference to the use case diagram"): single and double linked lists, nodes, head and pointers;
  class, object, instantiation, constructor, encapsulation, inheritance, overriding, polymorphism; strong and weak
  entities, participation, cardinality, surrogate keys; media queries; sessions and why a login needs them; the types of
  feasibility, testing and maintenance; include and extend; personas and test cases. A learnt answer is routine however
  exactly it must be worded.
- Standard algorithms and structures worked by hand: an insertion sort's iteration or a bubble sort's pass or steps
  (2022 Q3, 2026 Q1(b)), an insertion sort's trace table (2026 Q3(c)), a binary search's comparisons for a target and
  the most it needs (2024 Q1, 2025 Q2(b)), why a list cannot be searched (2022 Q2(b)), a linked list's pointers and head
  after an addition, a removal or a sort (2023 Q2(b), 2024 Q2); the output of given code or of a query on given data
  (2024 Q5(b)(ii), Q8(f); 2026 Q3(a)(ii)).
- The standard algorithms written, completed or designed on an Advanced Higher structure, in ascending or descending
  order, however many marks: binary search with its complex condition, insertion sort with its complex condition and its
  moves, bubble sort with its swapped flag, on an array of records by a field (2023 Q5(a)(ii), 2024 Q6(b)(i)), a 2-D
  array by a column, moving whole rows (2025 Q4(b)(i)), or an array of objects through its getters (2023 Q4(c)(ii), 2024
  Q5(d), 2025 Q3(f), with the top three displayed after); a given design's errors corrected (2025 Q2(c)). The reports
  ask centres to practise them on every Advanced Higher structure (2024, 2025): however long, routine.
- A Higher standard algorithm (a count, a total or an average, a maximum, a linear search) applied to an Advanced Higher
  structure as the question specifies: the planes due a service counted through a method (2022 Q4(d)(iii),
  "problem-solving" the report calls it, solved "by applying standard algorithms to arrays of objects", a kind it asks
  centres to keep practising), an average value for a town (2018 Q3(d)), a month's expenses totalled (2019 Q1(d)(ii)), a
  player found on a board (2026 Q4(d)(i)), the first unsold seat found in a 2-D array of records and priced by its row
  (2019 Q4(d)); a small design that follows given rules step by step (points by finishing place, 2025 Q10(b)(iii); a
  ladder's pointer followed, 2026 Q4(d)(iii); a bounce back from the last square, 2026 Q4(d)(ii); query results
  processed by a salon's rules, 2026 Q8(d)(i)).
- Declarations and definitions: a 2-D array with its dimensions and type, a record structure, an array of records or of
  objects, a class's or a subclass's first line, a method using the class's properties (2023 Q4(b)), an override (2026
  Q3(b)(i)), an object instantiated, an element assigned; and the steps such code always takes, pointed out or not: the
  data type stated (the reports ask for it every year), getters for private properties, the array's size, indexes from
  zero.
- Object-oriented code read as the course teaches: an instantiation's effect and the values its constructor assigns,
  defaults included; a method call's effect; why a private property cannot be set directly; overriding in given code;
  why a superclass array can hold subclass objects and why its element cannot call a subclass's method (2024 Q5(c)(ii),
  2025 Q3(c) and (e)(i), 2026 Q3(b)(ii): the reports teach it since 2024); a class diagram completed from a description
  (2026 Q3(d)).
- Database design and SQL: an entity-relationship diagram from the scenario's rules or an entity-occurrence diagram;
  strong and weak entities; a key's problem and a surrogate key's benefits; a data dictionary; CREATE TABLE with its
  constraints, or a faulty one corrected (2022 Q6); a query design completed; queries using the Advanced Higher operator
  the stated condition calls for (BETWEEN for a range of dates, IN for a list, ANY, IN or EXISTS with a subquery, NOT
  EXISTS for customers absent from one), HAVING for a condition on groups, written, completed or explained; a WHERE
  clause rewritten with them (2023 Q7(d)); INSERT, UPDATE and DELETE.
- Web: a media query explained or a layout adapted for print (2022 Q11(e), 2025 Q9(a)); forms with their action, method,
  names and values, a drop-down list (2023 Q10(c)(i)); $_GET and $_POST; mysqli_connect with given details,
  mysqli_query, mysqli_fetch_array, mysqli_num_rows, die and mysqli_close in their usual pattern, and errors in them
  found (2024 Q11(e)(ii)); table rows echoed; sessions explained for a login or for data kept across pages (2022 Q10,
  2024 Q11(d)(i), 2025 Q10(a)(i)); a server-side design's missing step (2024 Q11(c)(i)) or its purpose (2024 Q11(f)(i)).
- Analysis, testing and evaluation: requirements stated for a scenario; the feasibility a scenario shows, with a reason;
  user surveys' uses; a use case diagram drawn from a description or its errors found; a Gantt chart drawn or judged;
  the testing a scenario shows and how personas and test cases are used; why integrative testing is needed; the evidence
  that a sort works; a maintenance type with its reason; fitness for purpose judged from the evidence given.
- The integration the specification lists for each option, done as the course teaches it: a form's action and method or
  its submit button in the database section (2024 Q8(g), 2025 Q7(d)(i)), an INSERT, UPDATE or COUNT query in the web
  section (2024 Q11(c)(iii), 2025 Q10(b)(v), 2026 Q8(d)(ii)), a database table read into an array of records by a
  program (2024 Q6(a)), a choice made on the first of three pages shown on the third through a session (2023
  Q10(c)(ii)), a drop-down list's options generated from a query's results (2023 Q10(c)(iv)).

Non-routine (`false`): the part asks for more than the standard method applied as practised.
- A design or code for an unseen process: several steps the candidate must devise, or standard algorithms combined in
  one loop, beyond one standard algorithm applied as the question directs or the obvious use of its result. The reports'
  "unseen tasks": six robots placed at random empty cells (2022 Q5(a)(iii)), a player moved up the board (2022 Q5(b)), a
  robot's move with its collisions and captures (2022 Q5(c)), the unique local authorities extracted (2023 Q5(a)(i)), a
  rounded average for each authority (2023 Q5(a)(iii)), four searches driving a bar chart of asterisks (2023 Q5(b)),
  rows moved down an array of records to make room (2024 Q6(b)(ii)), each new reading matched with the previous one for
  a percentage fall (2024 Q6(b)(iii)); and like them, earthquake clusters counted (2025 Q4(c)) and positions numbered
  along a board that turns at each row (2026 Q4(c)(ii)); in the CfE papers, 40 random numbers each used exactly ten
  times (2017 Q4(b)), tickets allocated at random to between 3997 and 4000 (2018 Q4(c)).
- A step or an insight particular to the question that it does not lead the candidate to: why the superclass of three
  order types needs no constructor (2025 Q3(a)), how an extra item could still be added to the order (2025 Q3(e)(ii)),
  why the competitors are sorted in ascending order of time (2025 Q10(b)(i)), a loop's index that may not be an existing
  climber's ID (2024 Q11(f)(ii)).

The older course is the CfE AH (2016–2019); a part is judged against the course it was set for: its stacks and queues,
recursion and the call stack, quicksort, threads and the implications of computing were routine for it, as were its
standard algorithms on records, 2-D arrays and objects (2016 Q4(a)(ii), 2017 Q3(b), 2018 Q1(d) and Q4(b)). For a part
these lists leave borderline, the reports (2022–2025) find that most or many candidates manage a standard algorithm
traced or completed, a design with one missing step, a connection from given details, a session explained and a course
term applied; most gain only some of the marks of an unseen design ("statistical evidence shows that most candidates
receive partial marks", 2023, 2024), and only some or a few manage, year after year, reasoning particular to the
question's code. The integration the specification lists (data carried across several pages in a session, query results
turned into HTML) is not borderline: it is routine, though only some or a few manage it (Challenging, below).

## Challenging — in Advanced Higher Computing Science
Most of the parts the reports find challenging are routine: a course term that must be exact (double linked list,
final testing, adaptive maintenance), a standard algorithm written in full, object-oriented code tied to the class
diagram, the Advanced Higher SQL operator a condition needs, the mysqli function a step needs; and some non-routine
parts are not challenging. The reports (2022–2025; courses/ah-computing-science/reports/; part by part:
course_reports.json, tools/reports.py) comment on most parts of each paper, naming 10–22 a year that only some or a
few candidates managed and 10–24 that most or many managed, a question both options share counted in each. They define
"most" as over 70% (70% or more from 2025), "many" 50–69%, "some" 25–49%, "a few" under 25%, and they also say what
many or most "failed to" or "did not" do: "many failed" leaves under half who did, "most did not" under 30%; both are
challenging. A part's band is for its full marks: "most identified the use of BETWEEN, and some … HAVING" of a 2-mark
part (2022 Q8(c)) makes it challenging; a comment only on partial marks ("most candidates were able to achieve marks
for answers that were partially correct", the long designs) leaves it to its kind, as does a part they do not name. A
part praised under one heading can be faulted under another (2025 Q3(b): many used the right terms, only a few said
why the inherited method was changed): the lower band holds. They judge whole papers too ("some were more demanding
than intended", 2022; the integrated questions, 2024), boundaries adjusted. The schemes print no item statistics. There
are no reports for 2016–2019 to be had (the CfE reports are on the Wayback Machine only, offline when looked for in
October 2026) and none yet for 2026: those papers' labels rest on the kinds below.

Challenging is how candidates did, not what the setters meant: the reports' "more challenging" unseen designs went
better than the words suggest where they were mostly a standard algorithm (2023 Q5(b): most gained the binary search's
marks, many used its result), and the opening "C-level" questions hold parts many candidates miss (2022 Q1, 2024 Q1
and Q2(a)).

Not challenging (`false`): what most or many candidates manage, year after year.
- Standard algorithms worked by hand or corrected: an insertion sort's second iteration and a bubble sort's second
  pass (2022 Q3, most), an unsorted array for binary search (2022 Q2(b), most), the field a list is sorted on (2025
  Q2(a), many), a binary search design's errors and corrections (2025 Q2(c), many).
- Linked lists described in their terms: the changes as nodes leave and join (2023 Q2(b), most full marks), why a
  single list suits a queue (2023 Q2(a), many), the pointers of a sorted list (2024 Q2(b), most), the type of list for
  a board game with its reason (2025 Q1, most).
- 2-D arrays declared with their type and dimensions (2023 Q1, many; 2024 Q3(a), most; 2025 Q4(a), many) and an
  element assigned (2024 Q3(b), most).
- Object-oriented terms and reading: inheritance, constructors, polymorphism and arrays of objects (2022 Q4(a),
  (b)(i), (c) and (d)(ii), most), an array of objects and its first element (2023 Q4(c)(i), most and many), inheritance
  from a class diagram (2023 Q4(d)(i), most), overriding named (2023 Q4(d)(ii), most) and explained (2024 Q5(a),
  many), the output of method calls (2024 Q5(b)(ii), most), a setter's effect (2024 Q5(c)(i), most), why a private
  property cannot be read (2025 Q3(d), many), a bubble sort's loop and swap coded on objects (2024 Q5(d)(i) and
  (iii), most).
- Analysis and testing from a clear description: a missing database actor (2023 Q3(a), many), include and extend
  (2023 Q3(b), most), a use case diagram drawn (2024 Q8(b) and Q11(b), many), technical feasibility for hardware and
  software (2024 Q8(a), many; Q11(a), most), user surveys' uses (2025 Q5 and Q8, many), why integrative testing is
  needed (2025 Q7(d)(ii) and Q9(b), many), perfective maintenance for a rewrite (2025 Q4(d)(i), many).
- Databases: strong and weak entities and their participation (2023 Q6(a), many; 2024 Q7(a), most; 2025 Q6(a),
  many), a key's problem and a surrogate key to solve it (2023 Q6(b), most and many), PRIMARY and FOREIGN KEY clauses
  (2025 Q6(c), most), BETWEEN with HAVING (2025 Q7(a), many), a subquery's and a query's output (2024 Q8(f), most), NOT
  EXISTS explained (2025 Q7(c), many), a form's method and submit button in the database section (2025 Q7(d)(i), many).
- Web: the form's method matched to $_GET (2022 Q11(b), most), $_POST assignments (2024 Q11(c)(ii), most),
  mysqli_connect with given details (2022 Q11(c), many; 2025 Q10(a)(ii), most), mysqli_num_rows explained (2023 Q9(a),
  most), why a session is needed (2024 Q11(d)(i), many) and how sessions serve the pages (2025 Q10(a)(i), many), table
  rows written (2024 Q10, many), a design's missing lines (2024 Q11(c)(i), many) and purpose (2024 Q11(f)(i), most), a
  connection's username (2024 Q11(e)(i), many), a print layout described (2025 Q9(a), many), points allocated by
  selection (2025 Q10(b)(iii), many).

Challenging (`true`): the kinds of task and the traps only some or a few manage, year after year.
- The exact term or detail a learnt answer needs ("familiar with the correct terminology", 2024; "all the types of
  testing listed in the course specification", 2023–2025):
  - a double linked list named as double (2022 Q1, many did not);
  - the data type in a declaration: a 2-D array's (2022 Q5(a)(ii), many did not; some also missed a subclass's added
    instance variables', 2022 Q4(b)(ii)); "state the correct data types" (2022, 2023);
  - the testing a description shows: final testing by the development team adopting the persona (2022 Q8(f)(i) and
    Q11(f)(i), most unable; 2023 Q7(g)(i) and Q10(d)(i), a few; 2024 Q4(a), most short of full marks), end-user
    testing by its users (2023 Q7(g)(ii) and Q10(d)(ii), some; 2025 Q7(d)(iii), many described personas instead), the
    before-and-after evidence that a sort worked (2025 Q4(b)(ii), many unable);
  - the type of maintenance: adaptive for new versions of web technologies (2023 Q7(a) and Q10(a), many did not),
    perfective for a new feature with its reason (2024 Q4(b), many did not), though 2025 Q4(d)(i) went well;
  - the feasibility a stem highlights, with its reason (legal, for personal data: 2022 Q8(a)(i) and Q11(a)(i), many
    failed), though technical feasibility named from hardware and software went well (2024);
  - functional requirements rather than end-user ones (2022 Q5(a)(i), many failed);
  - a surrogate key's benefits stated precisely (2022 Q7, most failed; 2024 Q8(c), many did not; 2025 Q6(b), many
    lacked detail): "easier" or "quicker" alone gains nothing;
  - a media query's effect at its exact width (2023 Q8, only some full marks).
- Object-oriented code tied to the class diagram and the given code ("pay close attention to any UML class diagram",
  2023–2025):
  - a method written as a procedure that assigns to the encapsulated property, with the class's own methods (2023
    Q4(b): many ignored the need for a method);
  - a getter in a sort's comparison and the order asked for (2023 Q4(c)(ii): most did not use getPower(), many sorted
    the wrong way);
  - the values an instantiation gives each instance variable (2022 Q4(d)(i), a few), the constructor's defaults (2023
    Q4(a), some full marks);
  - polymorphism through a superclass array: why it can hold the subclasses' objects (2025 Q3(c), some), why its
    element cannot call a subclass's method (2024 Q5(c)(ii), a few; 2025 Q3(e)(i), many wrong), what to do instead
    (2025 Q3(e)(ii), a few), and an override explained by what it adds (2025 Q3(b), a few; "inheritance and
    polymorphism used interchangeably", 2025).
- Standard algorithms written in full or adapted to the structure: an insertion sort's pseudocode completed (2024
  Q6(b)(i), many did not), on records with the field and the comparison right (2023 Q5(a)(ii), many missed the
  field), on a 2-D array in descending order (2025 Q4(b)(i): a bubble sort for an insertion sort, ascending order,
  wrong indexing or iterations); a binary search's three comparisons (2024 Q1, many did not); a sorted linked list's
  head (2024 Q2(a), many did not).
- Unseen designs and code (the non-routine designs above): most candidates gain some marks, few a complete solution,
  every year (2022 Q5(a)(iii), (b) and (c); 2023 Q5(a)(i) and (a)(iii); 2024 Q6(b)(ii) and (iii); 2025 Q4(c)).
- Databases:
  - an entity-relationship diagram with every participation right (2022 Q8(b), very few full marks), though many
    managed since (2023 Q6(a), 2025 Q6(a));
  - the Advanced Higher operator a condition needs, where an earlier one would also work ("comparison operators
    introduced at National 5 level (<= and >=) rather than … BETWEEN, and … LIKE rather than … IN", 2025): ANY (2022
    Q8(d)(i), some), NOT with BETWEEN (2023 Q7(d), some), IN with HAVING (2023 Q7(f), some), EXISTS completing a query
    (2024 Q8(d), many did not), HAVING COUNT(*) with BETWEEN (2022 Q8(c), some);
  - a CREATE statement with all its constraints (2023 Q7(c), some full marks), EXISTS, a subquery and HAVING explained
    together (2023 Q7(e), some full marks);
  - fitness for purpose argued from the screenshots given (2022 Q8(f)(ii) and Q11(f)(ii), many failed), a Gantt
    chart's claims judged from the chart shown rather than in general (2023 Q7(b) and Q10(b), many gained 1 of 2).
- Web:
  - the mysqli function a step needs, with its arguments: mysqli_query and mysqli_num_rows (2022 Q11(d), many failed),
    mysqli_fetch_array (2023 Q9(b)(i), few), mysqli_query with the connection and the given $query (2023 Q10(c)(iii),
    some full marks);
  - HTML from PHP: tr and td around the fields (2023 Q9(b)(ii), many unable; better in 2024 Q10), a select element for
    a drop-down list (2023 Q10(c)(i), many did not), its options from query results (2023 Q10(c)(iv), a few);
  - sessions where data must cross several pages: in a login (2022 Q10, some), a value from the first of three pages
    (2023 Q10(c)(ii), most did not), a session variable's use on a later page (2024 Q11(d)(ii), some);
  - the statement a step needs: an UPDATE, not an INSERT (2025 Q10(b)(v), many used INSERT), a form's action and
    method in the database section (2024 Q8(g), most did not, with a low response rate; many managed in 2025 Q7(d)(i));
  - reasoning about a design or a query in its context: a problem in a design (2024 Q11(f)(ii), most did not), why
    results are sorted ascending (2025 Q10(b)(i), a few).
- A question that looks like a familiar one but asks something else, answered with the familiar answer: end-user or
  acceptance testing where the stem shows final testing with a persona (2024 Q4(a)); "the method has not been
  defined" where the array's superclass type is the reason (2024 Q5(c)(ii)); the object's own subclass rather than the
  array's type (2025 Q3(e)(i)); inheritance where the override's added charge is asked (2025 Q3(b)); a general account
  of Gantt charts (2023 Q7(b)); mysqli_num_rows again where mysqli_fetch_array is needed (2023 Q9(b)(i)); a bubble
  sort where an insertion sort is asked (2025 Q4(b)(i)); the comparator of an ascending sort for a descending one
  (2023 Q4(c)(ii)).

A standard task that went less well in one year only (an entity-relationship diagram's participation in 2022, a
form's attributes in the database section in 2024) is not challenging by its kind. Costing some candidates a mark, not
challenging alone: mysqli_connect's parameters out of order (2022 Q11(c), some), a local variable where the
encapsulated property should take the result (2023 Q4(b), a few).
