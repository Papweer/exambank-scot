# Advanced Higher Computing Science: classification vocabulary

The course's own vocabulary for the classification: its topics. The fields themselves are defined for every course in
`shared/classification/fields.md`, and the kinds of task are the computing family's
(`shared/classification/kinds/computing.md`); `docs/courses/classification.md` says how a course is classified.
Computing has no relationships sheet: every part's relationships are `[]`. Use the codes exactly.

## Topics
A part's topic is the content its marks test, from the three areas of study (`SDD`, `DDD`, `WDD`) or from the analysis,
testing and evaluation the specification sets out once for all three (`ADT`), as most parts on requirements,
feasibility, testing and maintenance are. The course has no skills codes, so a part's skills are always empty. A
question's unit is the unit with most of its marks.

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
- Analysis, testing and evaluation take their `ADT` topic in any section. Project management (a Gantt chart drawn, or
  its use for scheduling, resources and efficiency judged) is `ADT.feasibility`, and so is a legal question asked as a
  feasibility study (personal data and data protection law, 2022 Q8(a)(i)); legal, ethical, social, economic or
  environmental implications asked for their own sake (intellectual property and copyright, consent for marketing,
  servers' carbon emissions, driverless cars' decisions) are `OFF.implications`. Evidence that a sort, a search or a
  query works (the data before and after, expected against actual output, a breakpoint) is `ADT.testing`.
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
- `SDD.two_d_arrays` — 2-D arrays
- `SDD.records` — Records and parallel arrays
- `SDD.arrays_of_objects` — Arrays of objects
- `SDD.linked_lists` — Linked lists
- `SDD.binary_search` — Binary search
- `SDD.insertion_sort` — Insertion sort
- `SDD.bubble_sort` — Bubble sort
- `SDD.classes` — Classes and objects
- `SDD.inheritance` — Inheritance and polymorphism
- `SDD.db_connect` — Connecting to a database
- `SDD.design` — Top-level design and refinement

### DDD — Database design and development
- `DDD.er_diagrams` — Entity-relationship diagrams
- `DDD.keys` — Keys and surrogate keys
- `DDD.data_dictionary` — Data dictionaries
- `DDD.create_tables` — Creating and dropping tables
- `DDD.query_design` — Query design
- `DDD.select` — SELECT queries
- `DDD.subqueries` — Subqueries
- `DDD.dml` — INSERT, UPDATE and DELETE

### WDD — Web design and development
- `WDD.wireframes` — Wireframes and prototypes
- `WDD.media_queries` — CSS media queries
- `WDD.forms` — HTML forms and form data
- `WDD.tables` — HTML tables
- `WDD.server_processes` — Server-side processing
- `WDD.php_database` — PHP database functions
- `WDD.sessions` — Sessions

### ADT — Analysis, testing and evaluation
Cross-cutting: the specification's analysis, testing and evaluation, set out once for all three areas and asked in
every section (the question paper brief: analysis 3–8, testing 2–8 and evaluation 0–5 of the 55 marks, beside design
and implementation). A part on one of them usually tests nothing else and takes it as its topic; a part whose marks
test an area's content beside it has both (the impact of a data dictionary's types on testing, 2026 Q6(a)). Design and
implementation are each area's content and have no code here; neither has problem solving, nor integration, which the
part's topic shows (an HTML form in Section 2 is `WDD`'s, an SQL query in Section 3 `DDD`'s).
- `ADT.feasibility` — Feasibility and requirements
- `ADT.use_case` — UML use case diagrams
- `ADT.testing` — Testing and evaluation
- `ADT.maintenance` — Maintenance

### OFF — Old course topics
Not on the current course: content the first CfE AH course (the 2016–2019 papers) had and the current course dropped.
- `OFF.stacks_queues` — Stacks and queues
- `OFF.recursion` — Recursion
- `OFF.quicksort` — Quicksort
- `OFF.concurrency` — Concurrent programming
- `OFF.methodologies` — Development methodologies
- `OFF.implications` — Legal, ethical, social, economic and environmental implications
- `OFF.big_data` — Big data and analytics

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
