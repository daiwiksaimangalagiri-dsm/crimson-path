# PDF hand check (2026-12-01)

Programs read from the Education, Music, O'Neill and Public Health PDF bulletins are shipped only after a person compares them with the PDF. Result of the first check: **none pass**, so none ship. Students in those schools keep department-based picks, and Progress says their requirements aren't in CrimsonPath yet.

## What was found in each PDF

| PDF | Quiz programs found | Why they fail |
|---|---|---|
| O'Neill (`spea-ugrad-pdf.pdf`) | 22 of 27 | Courses are bullet lists that wrap across lines; topic sub-lists ("Community, Health, and Safety:") and the B.S.P.A. degree core run together, so majors come out with 64–367 groups where the bulletin has about 10. Environmental Management came closest: its "six courses" and "one of three courses" groups were right, its topic electives were not. |
| Public Health (`phb-pdf.pdf`) | 8 of 39 | Most majors are "Bachelor of Science in Applied Health Science, <major>" headings split over two or three lines; minors use names that differ from the quiz. Not compared further. |
| Education (`educ-ugrad-pdf.pdf`) | 6 of 17 | Majors are "Bachelor of Science in Education/<area>" across several lines, with content areas pointing to the College bulletin. Not compared further. |
| Music (`music-pdf.pdf`) | 5 of 43 | Instrument majors share one "Performance, Orchestral Instrument or Guitar" degree, and requirements are lessons and ensembles taken every semester ("1-1-1-1 cr."), which the planner can't represent. Courses have no department prefix (the collector adds MUS-). |

## What a second pass needs

- A parser per PDF that follows its own heading and list layout, instead of the shared line parser.
- O'Neill: split the B.S.P.A. and B.S.H.M.P. degree cores from each major, and read "N of the following" across topic sub-lists.
- Public Health and Education: match multi-line degree headings, and map their names to the quiz's.
- Music: a way to plan a course every semester (lessons, ensembles), which is a planner change, not only data.

The collector already reads all four PDFs (macOS PDFKit) and lists every unchecked program in `scripts/collect/raw/report.txt`.
