# Classification fields (every course)

What each question and each marked part of it is labelled with, in every course of the bank. A course's own vocabulary
(its topics, its relationships, what challenging looks like in it, from its papers and course reports) is
its `courses/<course>/taxonomy.md`; its kinds of task are its subject family's (`kinds/<family>.md` here, the family
named in its `course.json`). `tools/decision.py` sends Kind, Relationships and Material from here;
`docs/courses/classification.md` says how a course is classified, a new one included.

A multiple-choice question, or a written question not split into parts, is one marked part. Each marked part is
judged on its own, given what the parts before it have set up. A question's labels follow from its parts' (its topics
are its parts' topics and skills, its unit the content unit with most marks, its kind the kind with most marks, its
relationships all its parts' relationships), except whether it is on the course, which is judged for the whole
question. Challenging stays the parts' own: the site finds a question by its parts and shows which match.

## Topic, and skills
`topic`: the main topic of the course's list whose content the part's marks test, never one the question is only set in.
It's a content topic whenever any mark needs something the course teaches, even when most of the marks test a skill.
`secondary_topics` (optional, omitted when empty): other on-course content topics the part also tests besides its main
topic (never `SKILLS.*` or `OFF.*`, and empty on an off-course part). `skills`: the course's skills topics (its `SKILLS`
group) that the part also tests, if any: an uncertainty to find, an experimental method or analysis, an open-ended
question. An open-ended question about collisions has the collisions topic and the open-ended skill; only a part with no
content of its own (a mean and its uncertainty, nothing else) takes its skill as its topic as well. A part whose marks
need only the question's own information (reading its graph or table, a calculation on its values, a conclusion from its
results) has no content of its own, whatever context it is set in: it takes its skill as its topic, and it is on the
course. A part whose marks need content the current course no longer has takes the list's off-the-course code for it.

## Kind
What the candidate has to do for the part's marks: one of the subject family's kinds. Choose it by what the marking
instructions give most of the marks for and how a candidate gets there. A part's form (multiple choice, a short answer)
and its command word ("explain", "describe") decide it only where a kind's definition names them. Where two kinds fit
equally, take the one that quotes the part's opening words ("Outline …", "What is meant by …"), and the one listed
first if that doesn't settle it. A part with two commands ("Identify … Explain …") takes the one that earns most of its
marks.

## Relationships
Every relationship of the course's list that a candidate uses for the part's marks, in symbols or in words, in any
method its marking instructions accept, even when another method doesn't need it. Where they give only the answer, as
for multiple choice, count the usual methods. None for a part answered without one. Not one merely mentioned in the
question, not a value the question gives, and not one that only says which quantities a graph's axes take.

## Depends on, and what is given
`depends_on`: the earlier parts this part cannot be answered or understood without, or whose result helps in any method
for it, every one of them: a part whose result it uses, even when another method doesn't (a value or a conclusion that
part asked the candidate to find, or the value a "show that" part states, which a paper without that part would not
print), a part whose working or answer it asks about ("the calculation in (b)(ii)"), a part its words point back to
("what this tells us", "one of these principles", "the other two sectors"), a part that alone prints something it needs
(a program, an equation, a diagram), and a part whose diagram, graph or table it needs the candidate's additions to.
Never a part it only shares the stem's information with, nor one whose result the stem or the part itself also gives,
and only the results it uses itself: a horizontal distance uses the horizontal component, not the vertical one, and a
part that uses (b)'s result doesn't depend on the (a) that (b) used, unless a method for it uses (a)'s result directly.
`given`: for a part that depends on others, the sentence a paper prints when those parts are left out, stating each
result as the paper would (its wording, the value from the marking instructions' answer to that part or the value it
showed, its unit, numbers written as the paper writes them), for example "The magnitude of the change in momentum of the
ball during the bounce is 0·51 kg m s⁻¹."; for a part asking about an earlier part's working, what that part found and
how, as far as this part needs it; empty when it depends on none, and when what it needs is the candidate's own graph or
drawing, or their own answer where the earlier part has no one answer (a work, method, theory or example they chose,
what they described or evaluated): no sentence can give it, and stating the marking instructions' first example would
set a different question (the paper builder then asks the teacher for it, and Practice keeps that part). A result the
earlier part has one answer to (a value, a term, what its source shows) is stated, as above.

## On the course
Whether the question fits the current course specification, judged against its content as the specification lists it:
`yes` when every marked part is on the course; `no` when every marked part tests content the current course no longer
has, each taking the list's off-the-course code as its topic; `partial` when some marked parts are off the course and
some on it: each part the note names as off takes an off-the-course code, the others keep their topics. So a question
of one marked part is `yes` or `no`, never `partial`, and a part whose topic is on the course is on the course. The
note says which parts, and what content (empty for `yes`). It is judged by content alone: a question set in an older
paper's format, as a type of question the current papers no longer set (an older series' source comparison), or in an
older version of the course, is on the course when what it tests is; its kind says its type. A course whose topics
have no off-the-course code has every question on it.

## Challenging
Whether fewer than half of candidates get the part right: the course reports' "some" (25–49%) or "a few" (under 25%).
It is a judgement for a typical year's candidates, from the kind of task the part sets and what the course reports find
candidates get wrong year after year, not one question's own result: one year's candidates can do a little better or
worse. A practised task can be challenging (a definition, a standard experiment, a precise sketch) and an unusual one
not. The course's section, built from its reports, lists the kinds of task most
candidates manage and the kinds and traps only some or a few do. A part is challenging when it is one of the
challenging kinds or its marks turn on one of the traps; a calculation, a reading or a recall of a kind most manage
stays not challenging, however long or unusual it is. A trap counts only where the part turns on it.

## Material
For a part of a question printed with material (a case study, an article, sources, a booklet of them): whether the
material helps with the part's marks. A sheet holding a case study and its sources is one material. `yes`: the answers
need the material, or it holds something that makes them easier: an answer it states or points to, a fact, a figure or
an example the marks reward. `no`: it only sets the scene and holds nothing that helps with the marks. Judge by
comparing the expected answers with the material, not by whether the question names it: a part that never mentions the
case study is `yes` where its answers can be read from it. In doubt, it is `yes`: in the exam the candidate has the
material in front of them. `none`: a question with no material. Material printed apart from the question (a case study,
sources, a booklet) always counts, so its parts are `yes` or `no`. A short scenario, a table or a diagram in the
question itself counts only when the part's marks need something from it.
