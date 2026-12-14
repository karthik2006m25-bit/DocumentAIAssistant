from io import BytesIO
from pathlib import Path
from typing import Any

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt
from fpdf import FPDF


def build_markdown(title: str, paper: dict[str, Any]) -> str:
    lines = [f"# {title}", ""]
    for heading, body in paper.items():
        lines.extend([f"## {heading}", "", str(body).strip(), ""])
    return "\n".join(lines).strip() + "\n"


def escape_latex(value: Any) -> str:
    replacements = {
        "\\": r"\textbackslash{}",
        "&": r"\&",
        "%": r"\%",
        "$": r"\$",
        "#": r"\#",
        "_": r"\_",
        "{": r"\{",
        "}": r"\}",
        "~": r"\textasciitilde{}",
        "^": r"\textasciicircum{}",
    }
    return "".join(replacements.get(character, character) for character in str(value))


def build_latex(title: str, paper: dict[str, Any]) -> str:
    lines = [
        r"\documentclass[12pt]{article}",
        r"\usepackage[utf8]{inputenc}",
        r"\usepackage[T1]{fontenc}",
        r"\usepackage{hyperref}",
        "",
        r"\title{" + escape_latex(title) + "}",
        r"\date{}",
        "",
        r"\begin{document}",
        r"\maketitle",
    ]

    for heading, body in paper.items():
        lines.extend(["", r"\section{" + escape_latex(heading) + "}"])
        paragraphs = [paragraph.strip() for paragraph in str(body).split("\n\n") if paragraph.strip()]
        for paragraph in paragraphs:
            lines.extend(["", escape_latex(paragraph)])

    lines.extend(["", r"\end{document}", ""])
    return "\n".join(lines)


def export_docx(title: str, paper: dict[str, Any]) -> bytes:
    document = Document()
    title_paragraph = document.add_heading(title, level=0)
    title_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title_paragraph.runs[0].font.size = Pt(24)
    title_paragraph.runs[0].bold = True

    for heading, body in paper.items():
        document.add_heading(str(heading), level=1)
        for paragraph in str(body).split("\n\n"):
            paragraph_object = document.add_paragraph(paragraph.strip())
            paragraph_object.paragraph_format.line_spacing = 2
            if heading.lower() in {"references", "bibliography"}:
                paragraph_object.paragraph_format.first_line_indent = Pt(-18)
                paragraph_object.paragraph_format.left_indent = Pt(18)
    buffer = BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def export_pdf(title: str, paper: dict[str, Any]) -> bytes:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.set_margins(20, 20, 20)
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 18)
    pdf.multi_cell(0, 10, title, align="C")
    pdf.ln(4)

    for heading, body in paper.items():
        pdf.set_font("Helvetica", "B", 13)
        pdf.multi_cell(0, 8, str(heading))
        pdf.set_font("Helvetica", "", 11)
        for paragraph in str(body).split("\n\n"):
            pdf.multi_cell(0, 7, paragraph.strip())
            pdf.ln(2)

    return bytes(pdf.output())
