"""Splits a CBSE handbook "Computational Thinking and Artificial Intelligence" (Class 6, 7 or 8) into its chapter PDFs.

CBSE publishes each handbook as one file:
https://cbseacademic.nic.in/web_material/CurriculumMain27/CTAI_Pri6SH_2026-27.pdf
https://cbseacademic.nic.in/web_material/CurriculumMain27/CTAI_Pri7SH_2026-27.pdf
https://cbseacademic.nic.in/web_material/CurriculumMain27/CTAI_Pri8SH_2026-27.pdf

    pip install pypdf
    python scripts/split-ctai-handbook.py 7 CTAI_Pri7SH_2026-27.pdf <output folder>

Then: node scripts/upload-missing-books.cjs --grades 7 --from <output folder> --write
"""
import sys
from pathlib import Path

from pypdf import PdfReader, PdfWriter

# For each class: the file prefix, the pages of the edition, and the first and last PDF page of each chapter.
# Class 6: Part 1 (computational thinking) is 1-10, Part 2 (AI) is 11-14. Class 7: Part 1 is 1-8, Part 2 is 9-12.
# Class 8: Part 1 is 1-7, Part 2 is 8-11.
HANDBOOKS = {
    "6": ("f6ct1", 84, [(12, 14), (15, 17), (18, 20), (21, 25), (26, 30), (31, 34), (35, 36),
                        (37, 40), (41, 44), (45, 47), (49, 60), (61, 70), (71, 76), (77, 83)]),
    "7": ("g7ct1", 86, [(13, 15), (16, 18), (19, 24), (25, 27), (28, 30), (31, 38), (39, 41),
                        (42, 44), (46, 57), (58, 64), (65, 74), (75, 84)]),
    "8": ("g8ct1", 75, [(12, 14), (15, 17), (18, 24), (25, 27), (28, 30), (31, 33), (34, 36),
                        (38, 46), (47, 60), (61, 67), (68, 73)]),
}


def main(grade, source, out):
    prefix, pages, chapters = HANDBOOKS[grade]
    reader = PdfReader(source)
    if len(reader.pages) != pages:
        sys.exit(f"Expected the {pages}-page edition, found {len(reader.pages)} pages. Check the page ranges.")
    Path(out).mkdir(parents=True, exist_ok=True)
    for number, (first, last) in enumerate(chapters, 1):
        writer = PdfWriter()
        for page in range(first - 1, last):
            writer.add_page(reader.pages[page])
        writer.compress_identical_objects()
        writer.write(str(Path(out) / f"{prefix}{number:02d}.pdf"))


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] not in HANDBOOKS:
        sys.exit(__doc__)
    main(*sys.argv[1:])
