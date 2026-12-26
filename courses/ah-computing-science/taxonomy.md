# Advanced Higher Computing Science: classification vocabulary

The course's own vocabulary for the classification: its topics, and what challenging looks like in it. The fields
themselves are defined for every course in `shared/classification/fields.md`, and the kinds of task are the computing
family's (`shared/classification/kinds/computing.md`); `docs/courses/classification.md` says how a course is classified.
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

## Challenging — in Advanced Higher Computing Science
Most of the parts the reports find challenging are standard: a course term that must be exact (double linked list, final
testing, adaptive maintenance), a standard algorithm written in full, object-oriented code tied to the class diagram,
the Advanced Higher SQL operator a condition needs, the mysqli function a step needs; and some unfamiliar parts are not
challenging. The reports (2022–2025; courses/ah-computing-science/reports/; part by part: course_reports.json,
tools/reports.py) comment on most parts of each paper, naming 10–22 a year that only some or a few candidates managed
and 10–24 that most or many managed, a question both options share counted in each. They define "most" as over 70% (70%
or more from 2025), "many" 50–69%, "some" 25–49%, "a few" under 25%, and they also say what many or most "failed to" or
"did not" do: "many failed" leaves under half who did, "most did not" under 30%; both are challenging. A part's band is
for its full marks: "most identified the use of BETWEEN, and some … HAVING" of a 2-mark part (2022 Q8(c)) makes it
challenging; a comment only on partial marks ("most candidates were able to achieve marks for answers that were
partially correct", the long designs) leaves it to its kind, as does a part they do not name. A part praised under one
heading can be faulted under another (2025 Q3(b): many used the right terms, only a few said why the inherited method
was changed): the lower band holds. They judge whole papers too ("some were more demanding than intended", 2022; the
integrated questions, 2024), boundaries adjusted. The schemes print no item statistics. There are no reports for
2016–2019 to be had (the CfE reports are on the Wayback Machine only, offline when looked for in October 2026) and none
yet for 2026: those papers' labels rest on the kinds below.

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
- Unseen designs and code (designs unlike the standard ones): most candidates gain some marks, few a complete solution,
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
