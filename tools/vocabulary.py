"""What the SQA's papers and marking instructions print that the tools read as structure, not content: part labels and
the column titles and margin words of answer booklets and marking tables. One place for them, read by the index tools
(questions.py, parts.py), the converter (furniture, lines, scheme, reset) and the report reader: a subject whose papers
label their parts or head their tables otherwise changes it here (docs/adding_a_course.md, step 3).

  LETTER, ROMAN, CAPITAL   pattern fragments: a part's letter (a-h: "(i)" is a roman numeral), a sub-part's roman
                           numeral (i-viii), a sub-item's capital (A-F: Higher Chemistry 2026 Q7(b)(iii) runs to (E))
  SUBROMAN                 a sub-item's own items, capital roman numerals (I-IV: Higher Chemistry 2022 Q8(d)(i)(B)'s
                           "(I)", "(II)", "(III)", each with its mark)
  HEADER_WORDS             the words of answer booklets' and marking tables' column titles, lower case (a row of them
                           alone is a table's header: "Expected response", "Max mark", "Generic scheme")
  MARGIN_WORDS             a question paper's margin note, "DO NOT WRITE IN THIS MARGIN", lower case (set in capitals)
  code_line(text)          a line that reads as code: a listing's "Line 5", an HTML tag, a CSS rule, two of the
                           keywords of the SQA's reference language or SQL (CODE_WORDS) or keywords alone ("ELSE"): how
                           a line in a face that
                           printed both code and prose (Times, in Computing Science's 2014-2017 papers) is told apart
"""
import re

LETTER = r"[a-h]"
ROMAN = r"(?:viii|vii|vi|iv|v|i{1,3})"
CAPITAL = r"[A-F]"
SUBROMAN = r"(?:IV|I{1,3})"

HEADER_WORDS = {"question", "expected", "response", "max", "mark", "marks", "additional", "guidance", "sample",
                "answer", "answers", "answer/s", "and", "allocation", "notes", "inner", "outer", "margin", "commentary",
                "generic", "illustrative", "scheme", "awarded"}
MARGIN_WORDS = {"do", "not", "write", "in", "this", "margin"}

CODE_WORDS = {"DECLARE", "INITIALLY", "SET", "TO", "IF", "THEN", "ELSE", "END", "WHILE", "REPEAT", "UNTIL", "FOR",
              "FROM", "DO", "EACH", "STEP", "TIMES", "RECEIVE", "SEND", "DISPLAY", "KEYBOARD", "RETURN", "RETURNS",
              "FUNCTION", "PROCEDURE", "ARRAY", "OF", "INTEGER", "REAL", "STRING", "BOOLEAN", "CHARACTER", "RECORD",
              "CLASS", "METHODS", "CONSTRUCTOR", "THIS", "NEW", "OVERRIDE", "INHERITS", "OPEN", "CLOSE", "CREATE",
              "AND", "OR", "NOT", "TRUE", "FALSE", "SELECT", "WHERE", "INSERT", "INTO", "VALUES", "UPDATE", "DELETE",
              "ORDER", "GROUP", "BY", "ASC", "DESC", "LIKE", "COUNT", "SUM", "AVG", "MIN", "MAX"}
_TAG = re.compile(r"</?[a-zA-Z][a-zA-Z0-9]*(?:\s[^<>]*)?/?>")
_CSS = re.compile(r"[\w.#-]+\s*\{[^}]*:[^}]*;?")


def code_line(text):
    t = text.strip()
    if re.match(r"^Line\s+\d+\b", t) or _TAG.search(t) or _CSS.search(t):
        return True
    words = re.findall(r"\b[A-Z]{2,}\b", t)
    return len({w for w in words if w in CODE_WORDS}) >= 2 or bool(words) and t.split() == words and set(words) <= CODE_WORDS
