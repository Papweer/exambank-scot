"""What the SQA's papers and marking instructions print that the tools read as structure, not content: part labels and
the column titles and margin words of answer booklets and marking tables. One place for them, read by the index tools
(questions.py, parts.py), the converter (furniture, lines, scheme, reset) and the report reader: a subject whose papers
label their parts or head their tables otherwise changes it here (docs/adding_a_course.md, step 3).

  LETTER, ROMAN, CAPITAL   pattern fragments: a part's letter (a-h: "(i)" is a roman numeral), a sub-part's roman
                           numeral (i-viii), a sub-item's capital (A-F: Higher Chemistry 2026 Q7(b)(iii) runs to (E))
  SUBROMAN                 a sub-item's own items, capital roman numerals (I-IV: Higher Chemistry 2022 Q8(d)(i)(B)'s
                           "(I)", "(II)", "(III)", each with its mark)
  HEADER_WORDS             the words of answer booklets' and marking tables' column titles, lower case (a row of them
                           alone is a table's header: "Expected response", "Max mark", "Generic scheme"; old AH
                           Chemistry's "Acceptable Answer" and "Unacceptable answer")
  MARGIN_WORDS             a question paper's margin note, "DO NOT WRITE IN THIS MARGIN", lower case (set in capitals)
"""

LETTER = r"[a-h]"
ROMAN = r"(?:viii|vii|vi|iv|v|i{1,3})"
CAPITAL = r"[A-F]"
SUBROMAN = r"(?:IV|I{1,3})"

HEADER_WORDS = {"question", "expected", "response", "max", "mark", "marks", "additional", "guidance", "sample",
                "answer", "answers", "answer/s", "answer(s)", "and", "allocation", "notes", "inner", "outer", "margin",
                "commentary", "generic", "illustrative", "scheme", "awarded", "acceptable", "unacceptable"}
MARGIN_WORDS = {"do", "not", "write", "in", "this", "margin"}
