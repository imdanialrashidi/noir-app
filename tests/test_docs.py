import re
import unittest
from urllib.parse import unquote, urlsplit

from workflow.flow import ROOT, SKILLS


class Documentation(unittest.TestCase):
    def test_local_links_and_heading_targets(self):
        for doc in [ROOT / "README.md", *(ROOT / "docs").rglob("*.md")]:
            for link in re.findall(r"\]\(([^)\s]+)\)", doc.read_text(encoding="utf-8")):
                url = urlsplit(link)
                if url.scheme or url.netloc:
                    continue
                with self.subTest(document=doc.name, link=link):
                    target = (doc.parent / unquote(url.path)).resolve() if url.path else doc
                    self.assertTrue(target.is_relative_to(ROOT) and target.exists())
                    if url.fragment:
                        headings = re.findall(r"^#+ (.+)$", target.read_text(encoding="utf-8"), re.M)
                        self.assertIn(unquote(url.fragment), [h.lower().replace(" ", "-") for h in headings])

    def test_readme_links_to_guide_with_current_skills(self):
        guide = "docs/CODEX_PROMPTING_GUIDE.md"
        self.assertIn(f"]({guide})", (ROOT / "README.md").read_text(encoding="utf-8"))
        text = (ROOT / guide).read_text(encoding="utf-8")
        self.assertEqual(set(re.findall(r"\$([a-z][a-z-]+)", text)), set(SKILLS))
