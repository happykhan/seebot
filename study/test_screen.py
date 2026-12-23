"""Offline regression checks for the amended README screen."""

import unittest

from documents import witness


class WitnessTest(unittest.TestCase):
    def test_false_witnesses(self):
        for text in (
            "conda install example --channel free",
            "example [![build](badge)](url)",
            "example <img src='logo'>",
            "example [badge](https://site)",
            "# example --version",
            "See example --help",
        ):
            self.assertIsNone(witness("example", text), text)
        self.assertIsNone(witness("luigi", "luigi --module demo"))

    def test_command_context(self):
        for text in ("$ example --help", "Usage: example [options]", "  ./example -v"):
            self.assertEqual(witness("example", "conda install example --quiet\n" + text), 2)
