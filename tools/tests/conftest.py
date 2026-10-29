import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ.setdefault("COURSE", "n5-physics")   # (the course-reading tools need one; the classification tests patch what
                                                #  they write, and ask other courses in their own processes)
