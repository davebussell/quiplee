import sys
import unittest
from html import escape
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from qstrat.public_research import FREE_ARTICLE, PERMITTED_USE, public_home, public_stock

class Fixture:
    def __getattr__(self, key):
        raise AssertionError("Unexpected attempt to use site data: " + key)

    def href(self, depth, path):
        return "../" * depth + path

    def shell(self, path, title, desc, body, **options):
        if set(options) != {"active"}:
            raise AssertionError("Public preview must not ask for extra scripts")
        return ('<link rel="canonical" href="https://bethepuck.com/' + escape(path) +
                '"><title>' + escape(title) + '</title><meta name="description" content="' +
                escape(desc, quote=True) + '">' + body)

class PublicResearchTest(unittest.TestCase):
    def test_home_public_content(self):
        response = public_home(Fixture())
        for tag in ['rel="canonical" href="https://bethepuck.com/"', '<h1', 'fictional',
                    'method/', 'learn/', FREE_ARTICLE, 'id="screen"', 'me/']:
            self.assertIn(tag, response)
        for tag in ['noindex', '<script', 'screen.json', 'signals.json', '<table', 'Today\'s example']:
            self.assertNotIn(tag, response)

    def test_stock_canonical_and_escaping(self):
        response = public_stock(Fixture(), slug="example-co", name="<Example Co>", symbol="EX")
        self.assertIn('rel="canonical" href="https://bethepuck.com/stocks/example-co/"', response)
        self.assertIn('&lt;Example Co&gt; (EX)', response)
        self.assertNotIn('<Example Co>', response)
        self.assertIn('../../method/', response)

    def test_notice_appears_before_cta_on_both_previews(self):
        for page in (public_home(Fixture()), public_stock(
                Fixture(), slug="example-co", name="Example Co", symbol="EX")):
            self.assertIn('aria-describedby="research-permitted-use"', page)
            self.assertIn(escape(PERMITTED_USE), page)
            self.assertLess(page.index('id="research-permitted-use"'), page.index('Sign in or create an account'))
            for text in ('prior written permission', 'AI agents', 'bulk scraping',
                         'reproduction', 'redistribution', 'resale', 'training AI',
                         'applicable law', 'Third-party data providers', 'subscriber or API rights'):
                self.assertIn(text, page)

    def test_invalid_stock_path_rejected(self):
        with self.assertRaises(ValueError):
            public_stock(Fixture(), slug="../oops", name="Example", symbol="EX")

if __name__ == "__main__":
    unittest.main()
