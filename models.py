"""Pydantic models mirroring SCHEMA.md.

Every enum outside structural literals lives in data/vocab/tags.json.
An unknown value anywhere is a validation error, and validation errors
are build-fatal. That is the design, not a limitation.
"""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ROOT = Path(__file__).resolve().parent
VOCAB: dict[str, list[str]] = json.loads(
    (ROOT / "data" / "vocab" / "tags.json").read_text(encoding="utf-8")
)

CLASSIFICATIONS = ("creamery", "commodity", "processor", "excluded")


def _require(values: str | list[str], key: str, field: str) -> None:
    items = [values] if isinstance(values, str) else values
    unknown = [v for v in items if v not in VOCAB[key]]
    if unknown:
        raise ValueError(
            f"{field}: unknown {key} value(s) {unknown} — "
            f"fix the record, or add the term to data/vocab/tags.json deliberately"
        )


# build.py normalises DATCP's BusinessPhone to this one shape; an override that
# writes any other shape is a typo, and a typo in a phone number is a wrong call.
PHONE_SHAPE = r"^\(\d{3}\) \d{3}-\d{4}( ext\. \d{1,5})?$"


class Plant(BaseModel):
    model_config = ConfigDict(extra="forbid")
    datcp_id: str
    address: str
    city: str
    county: str
    # DATCP's BusinessPhone for this plant, "(715) 693-6662" or "… ext. 210";
    # 10 of 388 plants publish none.
    phone: str | None = Field(default=None, pattern=PHONE_SHAPE)
    operations: list[str]


class Retail(BaseModel):
    model_config = ConfigDict(extra="forbid")
    store: bool
    mail_order: bool
    online: bool


class Editorial(BaseModel):
    model_config = ConfigDict(extra="forbid")
    summary: str | None = None
    visit_notes: str | None = None
    photo: str | None = None


class Creamery(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    name: str
    aka: list[str] = []
    city: str
    # County comes from DATCP, so it is unknown for a company DFW lists that holds no
    # Wisconsin plant licence (Biery is Ohio, Cypress Grove California).
    county: str | None = None
    # SCHEMA.md requires lat/lng on an *exported* creamery — that is validation #5, and
    # build.validate() enforces it there. They stay optional on the model because a
    # creamery exists in the working dataset long before it is geocoded and pinned via
    # an override, and only `creamery`-classified rows are ever exported.
    lat: float | None = None
    lng: float | None = None
    address: str
    # The business phone filed on the home plant's licence — often the
    # company's head-office line, not the plant's door; null for a listing
    # with no licensed plant or a plant that filed none.
    phone: str | None = Field(default=None, pattern=PHONE_SHAPE)
    website: str | None = None
    retail: Retail
    plants: list[Plant] = []
    # The plant the pin stands on and the Contact block describes: the licensed
    # plant nearest the listing's point (data/geocode/plants.json), else the
    # lowest-numbered one. Null for a company with no licensed plant.
    home_plant: str | None = None
    dfw_company_id: int | None = None
    founded: int | None = None
    status: Literal["active", "closed"] = "active"
    editorial: Editorial = Editorial()


class SimilarRef(BaseModel):
    model_config = ConfigDict(extra="forbid")
    cheese_id: str
    score: float


class Cheese(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    name: str
    creamery_id: str
    family: str
    milk: list[str] = Field(min_length=1)
    texture: str
    age_band: str
    rind: str
    color: str
    flavor: list[str] = Field(min_length=2, max_length=6)
    add_ins: list[str] = []
    raw_milk: bool | None = None
    trademarked: bool = False
    wisconsin_original: bool = False
    description: str | None = None
    description_generated: bool = True
    image: str | None = None
    similar: list[SimilarRef] = []

    @field_validator("family")
    @classmethod
    def _family(cls, v: str) -> str:
        _require(v, "family", "cheese.family")
        return v

    @field_validator("milk")
    @classmethod
    def _milk(cls, v: list[str]) -> list[str]:
        _require(v, "milk", "cheese.milk")
        return v

    @field_validator("texture")
    @classmethod
    def _texture(cls, v: str) -> str:
        _require(v, "texture", "cheese.texture")
        return v

    @field_validator("age_band")
    @classmethod
    def _age_band(cls, v: str) -> str:
        _require(v, "age_band", "cheese.age_band")
        return v

    @field_validator("rind")
    @classmethod
    def _rind(cls, v: str) -> str:
        _require(v, "rind", "cheese.rind")
        return v

    @field_validator("color")
    @classmethod
    def _color(cls, v: str) -> str:
        _require(v, "color", "cheese.color")
        return v

    @field_validator("flavor")
    @classmethod
    def _flavor(cls, v: list[str]) -> list[str]:
        _require(v, "flavor", "cheese.flavor")
        return v

    @field_validator("add_ins")
    @classmethod
    def _add_ins(cls, v: list[str]) -> list[str]:
        _require(v, "add_ins", "cheese.add_ins")
        return v

    @model_validator(mode="after")
    def _id_shape(self) -> "Cheese":
        prefix = f"{self.creamery_id}--"
        if not self.id.startswith(prefix):
            raise ValueError(
                f"cheese id '{self.id}' must start with '{prefix}' "
                f"(convention: {{creamery-id}}--{{cheese-slug}})"
            )
        return self


class Certification(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: str
    year: int | None = None

    @field_validator("type")
    @classmethod
    def _type(cls, v: str) -> str:
        _require(v, "mc_certifications", "certification.type")
        return v


class Person(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    name: str
    creamery_ids: list[str] = Field(min_length=1)
    certifications: list[Certification] = Field(min_length=1)
    active: bool


class AwardEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")
    cheese_name: str
    maker: str
    company: str
    city: str


class Award(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    contest: Literal["wccc", "uscc"]
    year: int
    class_number: int
    class_name: str
    placement: int = Field(ge=1, le=3)
    finalist: bool = False
    champion: bool = False
    score: float | None = None
    entry: AwardEntry
    creamery_id: str | None = None
    cheese_id: str | None = None


class Highlight(BaseModel):
    model_config = ConfigDict(extra="forbid")
    cheese_id: str
    type: Literal["editorial", "sponsored"]
    label: str
    sponsor: str | None = None
    starts: str
    ends: str

    @field_validator("starts", "ends")
    @classmethod
    def _iso_date(cls, v: str) -> str:
        date.fromisoformat(v)  # raises on malformed dates
        return v

    @model_validator(mode="after")
    def _sponsor_rule(self) -> "Highlight":
        if (self.type == "sponsored") != (self.sponsor is not None):
            raise ValueError(
                "highlight: 'sponsor' is required when type='sponsored' and forbidden otherwise"
            )
        return self


class Sponsor(BaseModel):
    """A feature-level sponsorship slot ("Board Builder presented by …") — kept
    apart from highlights, which plug a *cheese*. Placement names a surface from
    the closed vocabulary; the frontend renders whatever active entry targets it,
    always in the sponsored visual language, and renders nothing when none does."""

    model_config = ConfigDict(extra="forbid")
    id: str
    name: str
    placement: str
    label: str
    url: str | None = None
    starts: str
    ends: str

    @field_validator("placement")
    @classmethod
    def _placement(cls, v: str) -> str:
        _require(v, "sponsor_placements", "sponsor.placement")
        return v

    @field_validator("url")
    @classmethod
    def _http_url(cls, v: str | None) -> str | None:
        # The frontend puts this straight into an href; only http(s) travels.
        if v is not None and not v.lower().startswith(("https://", "http://")):
            raise ValueError(f"sponsor url must be http(s), got '{v}'")
        return v

    @field_validator("starts", "ends")
    @classmethod
    def _iso_date(cls, v: str) -> str:
        date.fromisoformat(v)  # raises on malformed dates
        return v

    @model_validator(mode="after")
    def _window(self) -> "Sponsor":
        if self.starts > self.ends:
            raise ValueError(
                f"sponsor '{self.id}': window is inverted ({self.starts} > {self.ends}) "
                f"— an entry that can never be active is a mistake, not a pause"
            )
        return self


class FeaturedBoard(BaseModel):
    """A reader's (or the cheese desk's) board, featured in the Board Builder's
    gallery. Readers submit by email — the board's share link plus a photo of
    the real spread — and an editor curates entries into data/boards.json, so
    everything here has been through human hands. The photo is a locally hosted
    asset (web/public/boards/), never a hotlink."""

    model_config = ConfigDict(extra="forbid")
    id: str
    title: str
    # "The cheese desk" or a reader credit, newspaper style ("Margaret, Wausau").
    credit: str
    source: Literal["editorial", "reader"]
    cheese_ids: list[str] = Field(min_length=3, max_length=7)
    # Filename under web/public/boards/, once the reader's photo is in hand.
    image: str | None = None
    added: str

    @field_validator("added")
    @classmethod
    def _iso_date(cls, v: str) -> str:
        date.fromisoformat(v)  # raises on malformed dates
        return v

    @field_validator("image")
    @classmethod
    def _bare_filename(cls, v: str | None) -> str | None:
        # A filename under web/public/boards/ and nothing else — a slash or a
        # scheme here would be a hotlink smuggled into the gallery.
        if v is not None and (not v or any(ch in v for ch in "/\\:") or v.startswith(".")):
            raise ValueError(
                f"featured board image must be a bare filename in web/public/boards/, got '{v}'"
            )
        return v

    @model_validator(mode="after")
    def _shape(self) -> "FeaturedBoard":
        if len(set(self.cheese_ids)) != len(self.cheese_ids):
            raise ValueError(f"featured board '{self.id}' repeats a cheese")
        if len(self.cheese_ids) not in (3, 5, 7):
            raise ValueError(
                f"featured board '{self.id}' has {len(self.cheese_ids)} picks — "
                f"boards come in 3, 5 or 7"
            )
        return self


class TrioPick(BaseModel):
    model_config = ConfigDict(extra="forbid")
    cheese_id: str
    # The picker's own short line about this cheese, rendered as their words.
    note: str | None = Field(default=None, max_length=140)


class WeeklyTrio(BaseModel):
    """"This week's three": three cheeses recommended by a local business
    (source "sponsored", the cheap weekly ad slot) or by the cheese desk
    (source "editorial", which stands under the sold weeks so the slot is never
    empty). The business builds a three-cheese board in the Board Builder and
    emails the link; an editor enters it here. Sponsored entries always render
    in the sponsored visual language."""

    model_config = ConfigDict(extra="forbid")
    id: str
    source: Literal["editorial", "sponsored"]
    # The business as it should read ("Picked by …"), or "The cheese desk".
    name: str
    url: str | None = None
    picks: list[TrioPick]
    starts: str
    ends: str

    @field_validator("url")
    @classmethod
    def _http_url(cls, v: str | None) -> str | None:
        if v is not None and not v.lower().startswith(("https://", "http://")):
            raise ValueError(f"weekly trio url must be http(s), got '{v}'")
        return v

    @field_validator("starts", "ends")
    @classmethod
    def _iso_date(cls, v: str) -> str:
        date.fromisoformat(v)  # raises on malformed dates
        return v

    @model_validator(mode="after")
    def _shape(self) -> "WeeklyTrio":
        ids = [p.cheese_id for p in self.picks]
        if len(ids) != 3 or len(set(ids)) != 3:
            raise ValueError(f"weekly trio '{self.id}' must name exactly three different cheeses")
        if self.starts > self.ends:
            raise ValueError(
                f"weekly trio '{self.id}': window is inverted ({self.starts} > {self.ends})"
            )
        return self


class CrosswalkEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: Literal["datcp", "dfw", "masters", "contests"]
    source_key: str
    # None is a reviewed exclusion — "this record resolves to no canonical company,
    # deliberately" (a maple-syrup outfit entering a contest, a master's unlicensed
    # retail brand, an out-of-state entrant). Only a human may say so, hence manual.
    creamery_id: str | None
    method: Literal["auto", "manual"]

    @model_validator(mode="after")
    def _exclusion_is_manual(self) -> "CrosswalkEntry":
        if self.creamery_id is None and self.method != "manual":
            raise ValueError(
                "crosswalk: a null creamery_id is a reviewed exclusion and must be method='manual'"
            )
        return self
