from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Query


@dataclass
class Page:
    limite: int
    decalage: int


def _page(
    limite: Annotated[int, Query(ge=1, le=100)] = 50,
    decalage: Annotated[int, Query(ge=0)] = 0,
) -> Page:
    return Page(limite, decalage)


Pagination = Annotated[Page, Depends(_page)]
