# Classification fields (every course)

What each question and each marked part of it is labelled with, in every course of the bank. A course's own vocabulary
(its topics, its relationships, what routine and challenging look like in it, from its papers and course reports) is
its `courses/<course>/taxonomy.md`; its kinds of task are its subject family's (`kinds/<family>.md` here, the family
named in its `course.json`). `tools/classify.py prompt` gives these sections with the course's;
`docs/courses/classification.md` says how a course is classified, a new one included.

A multiple-choice question, or a written question not split into parts, is one marked part. Each marked part is
judged on its own, given what the parts before it have set up. A question's labels follow from its parts' (its topics
are its parts' topics and skills, its unit the content unit with most marks, its kind the kind with most marks, its
relationships all its parts' relationships), except whether it is on the course, which is judged for the whole
question. Routine and challenging stay the parts' own: the site finds a question by its parts and shows which match.

## Topic, and skills
`topic`: the main topic of the course's list whose content the part's marks test. `secondary_topics` (optional, omitted
when empty): other on-course content topics the part also tests besides its main topic (never `SKILLS.*` or `OFF.*`,
and empty on an off-course part). `skills`: the course's skills topics
(its `SKILLS` group) that the part also tests, if any: an uncertainty to find, an experimental method or analysis, an
open-ended question. An open-ended question about collisions has the collisions topic and the open-ended skill; a part
with no content of its own (a mean and its uncertainty, nothing else) takes its skill as its topic as well. A part whose
marks need only the question's own information (reading its graph or table, a calculation on its values, a conclusion
from its results) has no content of its own, whatever context it is set in: it takes its skill as its topic, and it is
on the course. A part whose marks need content the current course no longer has takes the list's off-the-course code
for it.

## Kind
What the candidate has to do for the part's marks: one of the subject family's kinds.

## Relationships
Every relationship of the course's list that the candidate must use for the part's marks, as its marking instructions
use them: none for a part answered without one. Not one merely mentioned in the question, and not a value the question
gives.

## Depends on, and what is given
`depends_on`: the earlier parts this part cannot be answered or understood without, every one of them: a part whose
result it uses (a value or a conclusion that part asked the candidate to find, or the value a "show that" part states,
which a paper without that part would not print), and a part whose working or answer it asks about ("the calculation
in (b)(ii)"). Never a part it only shares the stem's information with, and only the results it uses: a horizontal
distance uses the horizontal component, not the vertical one. `given`: for a part that depends on others, the
sentence a paper prints when those parts are left out, stating each result as the paper would (its wording, the value
from the marking instructions' answer to that part or the value it showed, its unit, numbers written as the paper
writes them), for example "The magnitude of the change in momentum of the ball during the bounce is 0·51 kg m s⁻¹.";
for a part asking about an earlier part's working, what that part found and how, as far as this part needs it; empty
when it depends on none, and when what it needs is the candidate's own graph or drawing, or their own answer where the
earlier part has no one answer (a work, method, theory or example they chose, what they described or evaluated): no
sentence can give it, and stating the marking instructions' first example would set a different question (the paper
builder then asks the teacher for it, and Practice keeps that part). A result the earlier part has one answer to (a
value, a term, what its source shows) is stated, as above.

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

## Routine or non-routine
The level of demand of the task a part sets, as the SQA designs its papers: a routine part is one a candidate working
at grade C is expected to manage; a non-routine part asks for what marks out a grade A candidate (the SQA's grade A
marks: "the level of demand of a question rather than the difficulty candidates may have"). Judge the demand of the
task, not how many candidates get it right: a routine part can be one many get wrong (a definition, a sign
convention, a unit), and a non-routine part can be short and worth one mark. The course's section says what each
looks like in it. Whatever a kind of question needs every time it is set is routine, pointed out or not; a learnt
answer is routine however demanding it is to learn; an open-ended question is always non-routine. A question from an
older course is judged against the course it was set for: a task that course drilled is routine even if the current
course no longer teaches it. A part the course's section leaves borderline is decided by how candidates do on that
kind of task in the course reports: a kind most candidates manage when it is set is routine; one only some or a few
manage, year after year, is non-routine.

## Challenging
Whether fewer than half of candidates get the part right: the course reports' "some" (25–49%) or "a few" (under 25%).
It is a judgement for a typical year's candidates, from the kind of task the part sets and what the course reports find
candidates get wrong year after year, not one question's own result: one year's candidates can do a little better or
worse. It is a label apart from routine: a routine part can be challenging (a definition, a standard experiment, a
precise sketch) and a non-routine part not. The course's section, built from its reports, lists the kinds of task most
candidates manage and the kinds and traps only some or a few do. A part is challenging when it is one of the
challenging kinds or its marks turn on one of the traps; a calculation, a reading or a recall of a kind most manage
stays not challenging, long or non-routine as it may be. A trap counts only where the part turns on it.

## Material
For a part of a question printed with material (a case study, an article, sources, a booklet of them): what the part
does with it. A sheet holding a case study and its sources is one material. `uses`: its marks' answers need the
material; a candidate without it could not earn them. `helps`: it can be answered from the course alone, but the
material holds something that makes it easier, an answer it states or points to, a fact, a figure or an example the
marks reward, so a candidate who saw it has an advantage. `context`: it only sets the scene; the material holds nothing
that helps with the marks. Judge by comparing the expected answers with the material, not by whether the question
names it: a question that never mentions the case study is `helps` where its answers can be read from it. In doubt
between `helps` and `context`, it is `helps`: in the exam the candidate has the material in front of them. `none`: the
question has no material.

## Dated
Whether the question's answers rest on law, guidance, advice or current affairs that have changed since the paper, so
that a learner should no longer rely on its marking instructions as they stand (a law replaced, dietary advice
revised, a government or a policy changed). `dated_note`: one short sentence saying what has changed, for a learner
to read on the question; empty when it is not dated. Judge what you know has changed, not the paper's age alone. It is
a label apart from whether the question is on the course.
