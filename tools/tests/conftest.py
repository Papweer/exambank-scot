import os, sys
import pytest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


def pytest_addoption(parser):
    parser.addoption("--slow", action="store_true", help="also run the checks over the whole test set (about a minute)")


def pytest_configure(config):
    config.addinivalue_line("markers", "slow: runs a check over the whole test set; only with --slow")


def pytest_collection_modifyitems(config, items):
    if config.getoption("--slow"):
        return
    skip = pytest.mark.skip(reason="whole test set: run with --slow")
    for item in items:
        if "slow" in item.keywords:
            item.add_marker(skip)
