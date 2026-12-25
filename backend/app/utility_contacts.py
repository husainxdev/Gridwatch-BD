"""Verified Sylhet & National electricity utility contacts, bilingual search, and idempotent seeding."""

import re
import unicodedata
import uuid

from fastapi import APIRouter, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .evidence_contracts import UtilityContactDirectory
from .models import DirectoryPlace, ElectricityOffice, Location

router = APIRouter(prefix="/api", tags=["utility contacts"])

CONTACTS_CHECKED_ON = "2026-12-20"
BOUNDARY_NOTE_BN = (
    "সীমান্তবর্তী এলাকার বাসিন্দারা কল করার আগে নিজের বিদ্যুৎ বিলে লেখা দপ্তর বা "
    "বিক্রয় ও বিতরণ বিভাগের নাম মিলিয়ে নিশ্চিত হয়ে নিন।"
)
BOUNDARY_NOTE_EN = (
    "Residents near utility boundaries should check their electricity bill to "
    "verify their exact office or Sales & Distribution division before calling."
)

POWER_DIVISION_URL = (
    "https://powerdivision.gov.bd/pages/static-pages/694032a435ce18e1c055fd65"
)
PGCB_URL = "https://pgcb.gov.bd/"
BPDB_SYLHET_ZONE_URL = (
    "https://pdb.sylhetdiv.gov.bd/pages/static-pages/"
    "যোগাযোগ-45221d-696cb54ec4774958d7ba4e79"
)
BPDB_SND1_URL = "https://pdb1.sylhet.gov.bd/"
BPDB_SND4_URL = "https://pdb4.sylhet.gov.bd/"
PBS1_DIRECTORY_URL = (
    "https://pbs1.sylhet.gov.bd/pages/static-pages/696cb410c4774958d7ba31af"
)
PBS2_DIRECTORY_URL = (
    "https://pbs2.sylhet.gov.bd/pages/static-pages/696ca21bc4774958d7b932b9"
)

_BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")


def _normalize_search(value: str) -> str:
    text = unicodedata.normalize("NFKC", value or "").translate(_BN_DIGITS)
    text = (
        text.replace("য়", "য়")
        .replace("ড়", "ড়")
        .replace("ঢ়", "ঢ়")
        .replace("–", " ")
        .replace("—", " ")
        .replace("-", " ")
        .replace("/", " ")
        .replace("·", " ")
    )
    text = re.sub(r"[^\w\s\u0980-\u09ff&]", " ", text, flags=re.UNICODE)
    return " ".join(text.casefold().split())


def _compact_search(value: str) -> str:
    return _normalize_search(value).replace(" ", "")


def _tel_uri(number: str) -> str:
    cleaned = re.sub(r"[^0-9+]", "", number.translate(_BN_DIGITS))
    return f"tel:{cleaned}"


def _entry(
    contact_id: str,
    *,
    category: str,
    provider_bn: str,
    provider_en: str,
    label_bn: str,
    label_en: str,
    numbers: list[str],
    scope_bn: str,
    scope_en: str,
    aliases: list[str],
    source_url: str,
    source_updated_on: str | None = None,
    dated_directory: bool = False,
    legacy_phone: str | None = None,
) -> dict:
    phones = [{"number": num, "tel": _tel_uri(num)} for num in numbers]
    return {
        "id": contact_id,
        "uuid": uuid.uuid5(
            uuid.NAMESPACE_URL,
            f"https://gridwatch.invalid/utility-contact/{contact_id}",
        ),
        "category": category,
        "provider_bn": provider_bn,
        "provider_en": provider_en,
        "label_bn": label_bn,
        "label_en": label_en,
        "phone": legacy_phone or re.sub(r"[^0-9]", "", numbers[0]),
        "phones": phones,
        "scope_bn": scope_bn,
        "scope_en": scope_en,
        "aliases": aliases,
        "source_url": source_url,
        "source_updated_on": source_updated_on,
        "dated_directory": dated_directory,
    }


SYLHET_UTILITY_CONTACTS: tuple[dict, ...] = (
    # --- National ---
    _entry(
        "power-division",
        category="national",
        provider_bn="বিদ্যুৎ বিভাগ",
        provider_en="Power Division",
        label_bn="বিদ্যুৎ বিভাগ কেন্দ্রীয় হটলাইন",
        label_en="Power Division central hotline",
        numbers=["16999"],
        scope_bn="জাতীয় বিদ্যুৎ অভিযোগ ও তথ্য সেবা",
        scope_en="National electricity complaint and information hotline",
        aliases=[
            "বিদ্যুৎ বিভাগ",
            "Power Division",
            "16999",
            "১৬৯৯৯",
            "জাতীয় বিদ্যুৎ হটলাইন",
            "National power hotline",
        ],
        source_url=POWER_DIVISION_URL,
        source_updated_on="2026-09-16",
    ),
    _entry(
        "bpdb",
        category="national",
        provider_bn="বাংলাদেশ বিদ্যুৎ উন্নয়ন বোর্ড (বিউবো)",
        provider_en="Bangladesh Power Development Board (BPDB)",
        label_bn="বিউবো কল সেন্টার",
        label_en="BPDB call centre",
        numbers=["16200"],
        legacy_phone="16200",
        scope_bn="বিউবো গ্রাহক কল সেন্টার",
        scope_en="BPDB customers",
        aliases=[
            "বিউবো",
            "বিপিডিবি",
            "BPDB",
            "PDB",
            "16200",
            "১৬২০০",
        ],
        source_url=POWER_DIVISION_URL,
        source_updated_on="2026-09-16",
    ),
    _entry(
        "palli",
        category="national",
        provider_bn="বাংলাদেশ পল্লী বিদ্যুতায়ন বোর্ড (বিআরইবি)",
        provider_en="Bangladesh Rural Electrification Board (BREB)",
        label_bn="পল্লী বিদ্যুৎ (বিআরইবি) কল সেন্টার",
        label_en="BREB / Palli Bidyut call centre",
        numbers=["16899"],
        legacy_phone="16899",
        scope_bn="পল্লী বিদ্যুৎ সমিতির গ্রাহক",
        scope_en="BREB / Palli Bidyut customers",
        aliases=[
            "পল্লী বিদ্যুৎ",
            "বিআরইবি",
            "BREB",
            "REB",
            "Palli Bidyut",
            "16899",
            "১৬৮৯৯",
        ],
        source_url=POWER_DIVISION_URL,
        source_updated_on="2026-09-16",
    ),
    _entry(
        "pgcb",
        category="national",
        provider_bn="পাওয়ার গ্রিড বাংলাদেশ (পিজিসিবি)",
        provider_en="Power Grid Bangladesh PLC (PGCB)",
        label_bn="পিজিসিবি জাতীয় গ্রিড তথ্য কক্ষ",
        label_en="PGCB national grid control / head office",
        numbers=["02-226600969"],
        scope_bn="জাতীয় সঞ্চালন গ্রিড (স্থানীয় সংযোগ অভিযোগের জন্য নয়)",
        scope_en="National transmission grid (not for household line complaints)",
        aliases=[
            "পিজিসিবি",
            "PGCB",
            "Power Grid",
            "পাওয়ার গ্রিড",
            "02-226600969",
            "02226600969",
        ],
        source_url=PGCB_URL,
        source_updated_on=None,
    ),
    # --- BPDB Sylhet ---
    _entry(
        "bpdb-sylhet-ce",
        category="bpdb_sylhet",
        provider_bn="বিপিডিবি সিলেট বিতরণ অঞ্চল",
        provider_en="BPDB Sylhet Distribution Zone",
        label_bn="বিউবো সিলেট প্রধান প্রকৌশলী (CE)",
        label_en="BPDB Sylhet Chief Engineer (CE)",
        numbers=["01755-582412"],
        scope_bn="বিউবো সিলেট বিতরণ অঞ্চলের প্রধান প্রকৌশলীর দপ্তর",
        scope_en="Office of the Chief Engineer, BPDB Sylhet Distribution Zone",
        aliases=[
            "বিপিডিবি সিলেট প্রধান প্রকৌশলী",
            "বিউবো সিলেট CE",
            "BPDB Sylhet CE",
            "Chief Engineer Sylhet",
            "01755-582412",
        ],
        source_url=BPDB_SYLHET_ZONE_URL,
        source_updated_on=None,
    ),
    _entry(
        "ambarkhana",
        category="bpdb_sylhet",
        provider_bn="বিপিডিবি সিলেট বিক্রয় ও বিতরণ বিভাগ-১",
        provider_en="BPDB Sylhet S&D-1",
        label_bn="আম্বরখানা অভিযোগ কেন্দ্র (বিউবো বি ও বি-১)",
        label_en="Ambarkhana complaint desk (BPDB Sylhet S&D-1)",
        numbers=["02997700427", "01786-958120"],
        legacy_phone="01786958120",
        scope_bn="বিউবো, সিলেট বিক্রয় ও বিতরণ বিভাগ-১ (আম্বরখানা ও পার্শ্ববর্তী এলাকা)",
        scope_en="BPDB Sylhet Sales & Distribution Division-1 (Ambarkhana area)",
        aliases=[
            "আম্বরখানা",
            "অম্বরখানা",
            "Ambarkhana",
            "Amborkhana",
            "BPDB Sylhet S&D-1",
            "BPDB S&D-1",
            "বিউবো বি ও বি ১",
            "বিক্রয় ও বিতরণ বিভাগ ১",
            "02997700427",
            "01786-958120",
            "01786958120",
        ],
        source_url=BPDB_SND1_URL,
        source_updated_on=None,
    ),
    _entry(
        "bpdb-snd1-xen",
        category="bpdb_sylhet",
        provider_bn="বিপিডিবি সিলেট বিক্রয় ও বিতরণ বিভাগ-১",
        provider_en="BPDB Sylhet S&D-1",
        label_bn="বিউবো সিলেট বি ও বি-১ নির্বাহী প্রকৌশলী (XEN)",
        label_en="BPDB Sylhet S&D-1 Executive Engineer (XEN)",
        numbers=["01755-582335"],
        scope_bn="বিউবো সিলেট বিক্রয় ও বিতরণ বিভাগ-১ (আম্বরখানা, চৌহাট্টা, জিন্দাবাজার, লামাবাজার)",
        scope_en="BPDB Sylhet S&D-1 (Ambarkhana, Chouhatta, Zindabazar, Lamabazar)",
        aliases=[
            "আম্বরখানা",
            "Ambarkhana",
            "চৌহাট্টা",
            "Chouhatta",
            "জিন্দাবাজার",
            "Zindabazar",
            "লামাবাজার",
            "Lamabazar",
            "BPDB Sylhet S&D-1",
            "S&D-1 XEN",
            "বি ও বি ১",
            "বিক্রয় ও বিতরণ বিভাগ ১",
            "01755-582335",
        ],
        source_url=BPDB_SND1_URL,
        source_updated_on=None,
    ),
    _entry(
        "bpdb-mirzajangal",
        category="bpdb_sylhet",
        provider_bn="বিপিডিবি সিলেট বিক্রয় ও বিতরণ বিভাগ-১",
        provider_en="BPDB Sylhet S&D-1",
        label_bn="মিরজাজাঙ্গাল অভিযোগ কেন্দ্র (বিউবো সিলেট)",
        label_en="Mirzajangal complaint desk (BPDB Sylhet)",
        numbers=["0821-717037"],
        scope_bn="মিরজাজাঙ্গাল ও পার্শ্ববর্তী বিউবো বিতরণ এলাকা",
        scope_en="Mirzajangal BPDB distribution complaint desk",
        aliases=[
            "মিরজাজাঙ্গাল",
            "মির্জাজাঙ্গাল",
            "Mirzajangal",
            "Mirzajanggal",
            "0821-717037",
            "0821717037",
        ],
        source_url=BPDB_SYLHET_ZONE_URL,
        source_updated_on=None,
    ),
    _entry(
        "bpdb-snd4-xen",
        category="bpdb_sylhet",
        provider_bn="বিপিডিবি সিলেট বিক্রয় ও বিতরণ বিভাগ-৪",
        provider_en="BPDB Sylhet S&D-4",
        label_bn="বিউবো সিলেট বি ও বি-৪ নির্বাহী প্রকৌশলী (XEN)",
        label_en="BPDB Sylhet S&D-4 Executive Engineer (XEN)",
        numbers=["01766-675044"],
        scope_bn="বিউবো সিলেট বিক্রয় ও বিতরণ বিভাগ-৪ (মদিনা মার্কেট, আখালিয়া, কুমারগাঁও, টুকেরবাজার)",
        scope_en="BPDB Sylhet S&D-4 (Madina Market, Akhalia, Kumargaon, Tuker Bazar)",
        aliases=[
            "মদিনা মার্কেট",
            "Madina Market",
            "Modina Market",
            "আখালিয়া",
            "Akhalia",
            "কুমারগাঁও",
            "Kumargaon",
            "টুকেরবাজার",
            "Tuker Bazar",
            "Tukerbazar",
            "BPDB Sylhet S&D-4",
            "S&D-4 XEN",
            "বি ও বি ৪",
            "বিক্রয় ও বিতরণ বিভাগ ৪",
            "01766-675044",
        ],
        source_url=BPDB_SND4_URL,
        source_updated_on=None,
    ),
    # --- Sylhet PBS-1 ---
    _entry(
        "pbs1-hq",
        category="sylhet_pbs_1",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-১",
        provider_en="Sylhet PBS-1",
        label_bn="সিলেট পবিস–১ সদর অভিযোগ কেন্দ্র",
        label_en="Sylhet PBS-1 headquarters complaint desk",
        numbers=["01769-401877"],
        legacy_phone="01769401877",
        scope_bn="সিলেট পবিস–১ সদর দপ্তর (গোটাটিকর, কদমতলী)",
        scope_en="Sylhet PBS-1 headquarters (Gotatikar, Kadamtali)",
        aliases=[
            "সিলেট পবিস ১",
            "সিলেট পল্লী বিদ্যুৎ ১",
            "Sylhet PBS-1",
            "Sylhet PBS 1 HQ",
            "গোটাটিকর",
            "Gotatikar",
            "01769-401877",
            "01769401877",
        ],
        source_url=PBS1_DIRECTORY_URL,
        source_updated_on="2025-09-01",
        dated_directory=True,
    ),
    _entry(
        "pbs1-dakshin-surma",
        category="sylhet_pbs_1",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-১",
        provider_en="Sylhet PBS-1",
        label_bn="সিলেট পবিস–১ · দক্ষিণ সুরমা অফিস",
        label_en="Sylhet PBS-1 · Dakshin Surma Office",
        numbers=["01769-401886"],
        scope_bn="দক্ষিণ সুরমা উপজেলা পল্লী বিদ্যুৎ সেবা এলাকা",
        scope_en="Dakshin Surma upazila service area under Sylhet PBS-1",
        aliases=[
            "দক্ষিণ সুরমা",
            "দক্ষিন সুরমা",
            "Dakshin Surma",
            "Dakshinsurma",
            "South Surma",
            "01769-401886",
        ],
        source_url=PBS1_DIRECTORY_URL,
        source_updated_on="2025-09-01",
        dated_directory=True,
    ),
    _entry(
        "pbs1-golapganj",
        category="sylhet_pbs_1",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-১",
        provider_en="Sylhet PBS-1",
        label_bn="সিলেট পবিস–১ · গোলাপগঞ্জ জোনাল অফিস",
        label_en="Sylhet PBS-1 · Golapganj Zonal Office",
        numbers=["01769-401870"],
        scope_bn="গোলাপগঞ্জ উপজেলা পল্লী বিদ্যুৎ সেবা এলাকা",
        scope_en="Golapganj upazila service area under Sylhet PBS-1",
        aliases=[
            "গোলাপগঞ্জ",
            "Golapganj",
            "Golapgonj",
            "Golapganj Upazila",
            "গোলাপগঞ্জ উপজেলা",
            "01769-401870",
            "01769401870",
        ],
        source_url=PBS1_DIRECTORY_URL,
        source_updated_on="2025-09-01",
        dated_directory=True,
    ),
    _entry(
        "pbs1-beanibazar",
        category="sylhet_pbs_1",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-১",
        provider_en="Sylhet PBS-1",
        label_bn="সিলেট পবিস–১ · বিয়ানীবাজার জোনাল অফিস",
        label_en="Sylhet PBS-1 · Beanibazar Zonal Office",
        numbers=["01769-401869"],
        scope_bn="বিয়ানীবাজার উপজেলা পল্লী বিদ্যুৎ সেবা এলাকা",
        scope_en="Beanibazar upazila service area under Sylhet PBS-1",
        aliases=[
            "বিয়ানীবাজার",
            "বিয়ানীবাজার",
            "Beanibazar",
            "Bianibazar",
            "Beani Bazar",
            "01769-401869",
        ],
        source_url=PBS1_DIRECTORY_URL,
        source_updated_on="2025-09-01",
        dated_directory=True,
    ),
    _entry(
        "pbs1-osmani-nagar",
        category="sylhet_pbs_1",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-১",
        provider_en="Sylhet PBS-1",
        label_bn="সিলেট পবিস–১ · ওসমানীনগর জোনাল অফিস",
        label_en="Sylhet PBS-1 · Osmani Nagar Zonal Office",
        numbers=["01769-401872"],
        scope_bn="ওসমানীনগর উপজেলা পল্লী বিদ্যুৎ সেবা এলাকা",
        scope_en="Osmani Nagar upazila service area under Sylhet PBS-1",
        aliases=[
            "ওসমানীনগর",
            "ওসমানী নগর",
            "Osmani Nagar",
            "Osmaninagar",
            "01769-401872",
        ],
        source_url=PBS1_DIRECTORY_URL,
        source_updated_on="2025-09-01",
        dated_directory=True,
    ),
    _entry(
        "pbs1-bishwanath",
        category="sylhet_pbs_1",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-১",
        provider_en="Sylhet PBS-1",
        label_bn="সিলেট পবিস–১ · বিশ্বনাথ জোনাল অফিস",
        label_en="Sylhet PBS-1 · Bishwanath Zonal Office",
        numbers=["01769-401873"],
        scope_bn="বিশ্বনাথ উপজেলা পল্লী বিদ্যুৎ সেবা এলাকা",
        scope_en="Bishwanath upazila service area under Sylhet PBS-1",
        aliases=[
            "বিশ্বনাথ",
            "Bishwanath",
            "Biswanath",
            "01769-401873",
        ],
        source_url=PBS1_DIRECTORY_URL,
        source_updated_on="2025-09-01",
        dated_directory=True,
    ),
    _entry(
        "pbs1-zakiganj",
        category="sylhet_pbs_1",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-১",
        provider_en="Sylhet PBS-1",
        label_bn="সিলেট পবিস–১ · জকিগঞ্জ জোনাল অফিস",
        label_en="Sylhet PBS-1 · Zakiganj Zonal Office",
        numbers=["01769-401871"],
        scope_bn="জকিগঞ্জ উপজেলা পল্লী বিদ্যুৎ সেবা এলাকা",
        scope_en="Zakiganj upazila service area under Sylhet PBS-1",
        aliases=[
            "জকিগঞ্জ",
            "Zakiganj",
            "Jakiganj",
            "Zakigonj",
            "01769-401871",
        ],
        source_url=PBS1_DIRECTORY_URL,
        source_updated_on="2025-09-01",
        dated_directory=True,
    ),
    _entry(
        "pbs1-fenchuganj",
        category="sylhet_pbs_1",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-১",
        provider_en="Sylhet PBS-1",
        label_bn="সিলেট পবিস–১ · ফেঞ্চুগঞ্জ অফিস",
        label_en="Sylhet PBS-1 · Fenchuganj Office",
        numbers=["01769-401874"],
        scope_bn="ফেঞ্চুগঞ্জ উপজেলা পল্লী বিদ্যুৎ সেবা এলাকা",
        scope_en="Fenchuganj upazila service area under Sylhet PBS-1",
        aliases=[
            "ফেঞ্চুগঞ্জ",
            "Fenchuganj",
            "Fenchugonj",
            "01769-401874",
        ],
        source_url=PBS1_DIRECTORY_URL,
        source_updated_on="2025-09-01",
        dated_directory=True,
    ),
    _entry(
        "pbs1-balaganj",
        category="sylhet_pbs_1",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-১",
        provider_en="Sylhet PBS-1",
        label_bn="সিলেট পবিস–১ · বালাগঞ্জ অফিস",
        label_en="Sylhet PBS-1 · Balaganj Office",
        numbers=["01769-401875"],
        scope_bn="বালাগঞ্জ উপজেলা পল্লী বিদ্যুৎ সেবা এলাকা",
        scope_en="Balaganj upazila service area under Sylhet PBS-1",
        aliases=[
            "বালাগঞ্জ",
            "Balaganj",
            "Balagonj",
            "01769-401875",
        ],
        source_url=PBS1_DIRECTORY_URL,
        source_updated_on="2025-09-01",
        dated_directory=True,
    ),
    # --- Sylhet PBS-2 ---
    _entry(
        "pbs2-hq",
        category="sylhet_pbs_2",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-২",
        provider_en="Sylhet PBS-2",
        label_bn="সিলেট পবিস–২ সদর অভিযোগ কেন্দ্র",
        label_en="Sylhet PBS-2 headquarters complaint desk",
        numbers=["01769-401895"],
        legacy_phone="01769401895",
        scope_bn="সিলেট পবিস–২ সদর দপ্তর (দরবস্ত, জৈন্তাপুর)",
        scope_en="Sylhet PBS-2 headquarters (Darbasta, Jaintiapur)",
        aliases=[
            "সিলেট পবিস ২",
            "সিলেট পল্লী বিদ্যুৎ ২",
            "Sylhet PBS-2",
            "Sylhet PBS 2 HQ",
            "জৈন্তাপুর",
            "Jaintiapur",
            "দরবস্ত",
            "Darbasta",
            "01769-401895",
            "01769401895",
        ],
        source_url=PBS2_DIRECTORY_URL,
        source_updated_on="2022-08-13",
        dated_directory=True,
    ),
    _entry(
        "pbs2-gowainghat",
        category="sylhet_pbs_2",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-২",
        provider_en="Sylhet PBS-2",
        label_bn="সিলেট পবিস–২ · গোয়াইনঘাট অফিস",
        label_en="Sylhet PBS-2 · Gowainghat Office",
        numbers=["01769-401896"],
        scope_bn="গোয়াইনঘাট উপজেলা পল্লী বিদ্যুৎ সেবা এলাকা",
        scope_en="Gowainghat upazila service area under Sylhet PBS-2",
        aliases=[
            "গোয়াইনঘাট",
            "গোয়াইনঘাট",
            "Gowainghat",
            "Goainghat",
            "01769-401896",
        ],
        source_url=PBS2_DIRECTORY_URL,
        source_updated_on="2022-08-13",
        dated_directory=True,
    ),
    _entry(
        "pbs2-shiber-bazar",
        category="sylhet_pbs_2",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-২",
        provider_en="Sylhet PBS-2",
        label_bn="সিলেট পবিস–২ · শিবের বাজার সাব-জোনাল অফিস",
        label_en="Sylhet PBS-2 · Shiber Bazar Sub-Zonal Office",
        numbers=["01769-401898"],
        scope_bn="শিবের বাজার ও পার্শ্ববর্তী সিলেট সদর উত্তর পল্লী বিদ্যুৎ এলাকা",
        scope_en="Shiber Bazar sub-zonal area under Sylhet PBS-2",
        aliases=[
            "শিবের বাজার",
            "শিবেরবাজার",
            "Shiber Bazar",
            "Shiberbazar",
            "01769-401898",
        ],
        source_url=PBS2_DIRECTORY_URL,
        source_updated_on="2022-08-13",
        dated_directory=True,
    ),
    _entry(
        "pbs2-gachbari",
        category="sylhet_pbs_2",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-২",
        provider_en="Sylhet PBS-2",
        label_bn="সিলেট পবিস–২ · গাছবাড়ী সাব-জোনাল অফিস",
        label_en="Sylhet PBS-2 · Gachbari Sub-Zonal Office",
        numbers=["01769-401900"],
        scope_bn="গাছবাড়ী ও পার্শ্ববর্তী কানাইঘাট পল্লী বিদ্যুৎ এলাকা",
        scope_en="Gachbari sub-zonal area under Sylhet PBS-2",
        aliases=[
            "গাছবাড়ী",
            "গাছবাড়ি",
            "Gachbari",
            "Gachhbari",
            "01769-401900",
        ],
        source_url=PBS2_DIRECTORY_URL,
        source_updated_on="2022-08-13",
        dated_directory=True,
    ),
    _entry(
        "pbs2-kanaighat",
        category="sylhet_pbs_2",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-২",
        provider_en="Sylhet PBS-2",
        label_bn="সিলেট পবিস–২ · কানাইঘাট জোনাল অফিস",
        label_en="Sylhet PBS-2 · Kanaighat Zonal Office",
        numbers=["01769-400802"],
        scope_bn="কানাইঘাট উপজেলা পল্লী বিদ্যুৎ সেবা এলাকা",
        scope_en="Kanaighat upazila service area under Sylhet PBS-2",
        aliases=[
            "কানাইঘাট",
            "Kanaighat",
            "01769-400802",
        ],
        source_url=PBS2_DIRECTORY_URL,
        source_updated_on="2022-08-13",
        dated_directory=True,
    ),
    _entry(
        "pbs2-companiganj",
        category="sylhet_pbs_2",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-২",
        provider_en="Sylhet PBS-2",
        label_bn="সিলেট পবিস–২ · কোম্পানীগঞ্জ জোনাল অফিস",
        label_en="Sylhet PBS-2 · Companiganj Zonal Office",
        numbers=["01769-400803"],
        scope_bn="কোম্পানীগঞ্জ উপজেলা পল্লী বিদ্যুৎ সেবা এলাকা",
        scope_en="Companiganj upazila service area under Sylhet PBS-2",
        aliases=[
            "কোম্পানীগঞ্জ",
            "কোম্পানিগঞ্জ",
            "Companiganj",
            "Companyganj",
            "01769-400803",
        ],
        source_url=PBS2_DIRECTORY_URL,
        source_updated_on="2022-08-13",
        dated_directory=True,
    ),
    _entry(
        "pbs2-salutikor",
        category="sylhet_pbs_2",
        provider_bn="সিলেট পল্লী বিদ্যুৎ সমিতি-২",
        provider_en="Sylhet PBS-2",
        label_bn="সিলেট পবিস–২ · সালুটিকর অভিযোগ কেন্দ্র",
        label_en="Sylhet PBS-2 · Salutikor Complaint Centre",
        numbers=["01769-401897"],
        scope_bn="সালুটিকর ও পার্শ্ববর্তী পল্লী বিদ্যুৎ সেবা এলাকা",
        scope_en="Salutikor area under Sylhet PBS-2",
        aliases=[
            "সালুটিকর",
            "Salutikor",
            "Salutikar",
            "01769-401897",
        ],
        source_url=PBS2_DIRECTORY_URL,
        source_updated_on="2022-08-13",
        dated_directory=True,
    ),
)

# Verified ElectricityOffice rows for idempotent DB upsert without breaking existing IDs
VERIFIED_ELECTRICITY_OFFICES: tuple[dict, ...] = (
    {
        "slug": "power-division-bd",
        "name_bn": "বিদ্যুৎ বিভাগ",
        "name_en": "Power Division, Bangladesh",
        "source_url": POWER_DIVISION_URL,
    },
    {
        "slug": "breb-bd",
        "name_bn": "বাংলাদেশ পল্লী বিদ্যুতায়ন বোর্ড (বিআরইবি)",
        "name_en": "Bangladesh Rural Electrification Board (BREB)",
        "source_url": POWER_DIVISION_URL,
    },
    {
        "slug": "pgcb-bd",
        "name_bn": "পাওয়ার গ্রিড বাংলাদেশ পিএলসি (পিজিসিবি)",
        "name_en": "Power Grid Bangladesh PLC (PGCB)",
        "source_url": PGCB_URL,
    },
    {
        "slug": "bpdb-sylhet-zone",
        "name_bn": "বিউবো, সিলেট বিতরণ অঞ্চল",
        "name_en": "BPDB Sylhet Distribution Zone",
        "source_url": BPDB_SYLHET_ZONE_URL,
    },
    {
        "slug": "bpdb-sylhet-snd-1",
        "name_bn": "বিউবো, সিলেট বিক্রয় ও বিতরণ বিভাগ-১",
        "name_en": "BPDB Sylhet Sales & Distribution Division-1",
        "source_url": BPDB_SND1_URL,
    },
    {
        "slug": "bpdb-sylhet-snd-4",
        "name_bn": "বিউবো, সিলেট বিক্রয় ও বিতরণ বিভাগ-৪",
        "name_en": "BPDB Sylhet Sales & Distribution Division-4",
        "source_url": BPDB_SND4_URL,
    },
    {
        "slug": "sylhet-pbs-1",
        "name_bn": "সিলেট পল্লী বিদ্যুৎ সমিতি-১",
        "name_en": "Sylhet Palli Bidyut Samity-1 (Sylhet PBS-1)",
        "source_url": PBS1_DIRECTORY_URL,
    },
    {
        "slug": "sylhet-pbs-2",
        "name_bn": "সিলেট পল্লী বিদ্যুৎ সমিতি-২",
        "name_en": "Sylhet Palli Bidyut Samity-2 (Sylhet PBS-2)",
        "source_url": PBS2_DIRECTORY_URL,
    },
)

# Bilingual aliases for Sylhet upazilas/areas (preserves Location.name_en and Location.id)
SYLHET_BILINGUAL_LOCATION_ALIASES: dict[str, tuple[str, ...]] = {
    "গোলাপগঞ্জ": ("Golapganj", "Golapgonj", "Sylhet PBS-1", "সিলেট পবিস-১"),
    "দক্ষিণ সুরমা": ("Dakshin Surma", "Dakshinsurma", "South Surma", "Sylhet PBS-1"),
    "বিয়ানীবাজার": ("Beanibazar", "Bianibazar", "বিয়ানীবাজার", "Sylhet PBS-1"),
    "বিয়ানীবাজার": ("Beanibazar", "Bianibazar", "বিয়ানীবাজার", "Sylhet PBS-1"),
    "ওসমানীনগর": ("Osmani Nagar", "Osmaninagar", "ওসমানী নগর", "Sylhet PBS-1"),
    "বিশ্বনাথ": ("Bishwanath", "Biswanath", "Sylhet PBS-1"),
    "জকিগঞ্জ": ("Zakiganj", "Jakiganj", "Zakigonj", "Sylhet PBS-1"),
    "ফেঞ্চুগঞ্জ": ("Fenchuganj", "Fenchugonj", "Sylhet PBS-1"),
    "বালাগঞ্জ": ("Balaganj", "Balagonj", "Sylhet PBS-1"),
    "গোয়াইনঘাট": ("Gowainghat", "Goainghat", "গোয়াইনঘাট", "Sylhet PBS-2"),
    "গোয়াইনঘাট": ("Gowainghat", "Goainghat", "গোয়াইনঘাট", "Sylhet PBS-2"),
    "কানাইঘাট": ("Kanaighat", "Sylhet PBS-2"),
    "কোম্পানীগঞ্জ": ("Companiganj", "Companyganj", "কোম্পানিগঞ্জ", "Sylhet PBS-2"),
    "জৈন্তাপুর": ("Jaintiapur", "Jaintapur", "Sylhet PBS-2"),
    "সিলেট সদর": ("Sylhet Sadar", "Shiber Bazar", "Salutikor"),
}


def search_utility_contacts(query: str = "") -> list[dict]:
    term = _normalize_search(query)
    compact = _compact_search(query)
    if not term:
        return list(SYLHET_UTILITY_CONTACTS)

    words = term.split()
    scored: list[tuple[int, int, dict]] = []
    for index, item in enumerate(SYLHET_UTILITY_CONTACTS):
        alias_norms = [_normalize_search(a) for a in item["aliases"]]
        alias_compacts = [_compact_search(a) for a in item["aliases"]]
        all_fields = [
            *alias_norms,
            _normalize_search(item["label_bn"]),
            _normalize_search(item["label_en"]),
            _normalize_search(item["provider_bn"]),
            _normalize_search(item["provider_en"]),
            _normalize_search(item["scope_bn"]),
            _normalize_search(item["scope_en"]),
            *[_normalize_search(p["number"]) for p in item["phones"]],
        ]
        all_compacts = [f.replace(" ", "") for f in all_fields]

        if term in alias_norms or (compact and compact in alias_compacts):
            rank = 0
        elif any(a.startswith(term) for a in alias_norms) or (
            compact and any(a.startswith(compact) for a in alias_compacts)
        ):
            rank = 1
        elif any(f.startswith(term) for f in all_fields):
            rank = 2
        elif all(any(w in f for f in all_fields) for w in words) or (
            compact and any(compact in c for c in all_compacts)
        ):
            rank = 3
        else:
            continue
        scored.append((rank, index, item))

    scored.sort(key=lambda entry: (entry[0], entry[1]))
    return [entry[2] for entry in scored]


@router.get("/utility-contacts", response_model=UtilityContactDirectory)
def list_utility_contacts(
    q: str = Query("", max_length=120),
    search: str = Query("", max_length=120),
):
    effective_query = (q or search).strip()
    matches = search_utility_contacts(effective_query)
    return {
        "checked_on": CONTACTS_CHECKED_ON,
        "boundary_note_bn": BOUNDARY_NOTE_BN,
        "boundary_note_en": BOUNDARY_NOTE_EN,
        "query": effective_query,
        "total": len(matches),
        "items": matches,
    }


def seed_sylhet_utilities(db: Session) -> dict:
    """Idempotently seed/update ElectricityOffice rows and bilingual Location aliases without breaking IDs."""
    offices_created = 0
    offices_updated = 0
    for spec in VERIFIED_ELECTRICITY_OFFICES:
        deterministic_id = uuid.uuid5(
            uuid.NAMESPACE_URL, f"https://gridwatch.invalid/office/{spec['slug']}"
        )
        existing = db.scalar(
            select(ElectricityOffice).where(
                or_(
                    ElectricityOffice.id == deterministic_id,
                    func.lower(func.btrim(ElectricityOffice.name_en))
                    == spec["name_en"].strip().lower(),
                )
            )
        )
        if existing is None:
            db.add(
                ElectricityOffice(
                    id=deterministic_id,
                    name_bn=spec["name_bn"],
                    name_en=spec["name_en"],
                    source_url=spec["source_url"],
                    is_active=True,
                )
            )
            offices_created += 1
        else:
            # Preserve existing.id and review state; update display/source fields only if needed
            changed = False
            for field in ("name_bn", "source_url"):
                if getattr(existing, field) != spec[field]:
                    setattr(existing, field, spec[field])
                    changed = True
            if changed:
                offices_updated += 1

    locations_enriched = 0
    bn_keys = list(SYLHET_BILINGUAL_LOCATION_ALIASES.keys())
    for loc in db.scalars(select(Location).where(Location.name_bn.in_(bn_keys))).all():
        extra = SYLHET_BILINGUAL_LOCATION_ALIASES.get(loc.name_bn, ())
        merged = list(dict.fromkeys([*(loc.aliases or []), *extra]))
        if merged != (loc.aliases or []):
            loc.aliases = merged
            locations_enriched += 1

    places_enriched = 0
    for place in db.scalars(
        select(DirectoryPlace).where(DirectoryPlace.name_bn.in_(bn_keys))
    ).all():
        extra = SYLHET_BILINGUAL_LOCATION_ALIASES.get(place.name_bn or "", ())
        merged = list(dict.fromkeys([*(place.aliases or []), *extra]))
        if merged != (place.aliases or []):
            place.aliases = merged
            places_enriched += 1

    db.flush()
    return {
        "offices_created": offices_created,
        "offices_updated": offices_updated,
        "locations_enriched": locations_enriched,
        "directory_places_enriched": places_enriched,
    }
