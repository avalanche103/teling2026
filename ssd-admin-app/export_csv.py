#!/usr/bin/env python3
"""Экспорт SSD каталога в CSV"""

import csv
import sqlite3
from pathlib import Path

from catalog_utils import (
    apply_product_overrides,
    build_export_pricing,
    ensure_product_overrides_table,
    extract_offer_fields,
    is_allowed_ssd_brand_in_scs_copper,
    is_blocked_export_brand,
    safe_json_loads,
)

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "ssd_catalog.db"
EXPORT_DIR = BASE_DIR / "export"


def set_export_dir(path: Path) -> Path:
    """Установить папку для CSV-экспорта."""
    global EXPORT_DIR
    export_dir = Path(path)
    export_dir.mkdir(parents=True, exist_ok=True)
    EXPORT_DIR = export_dir
    return EXPORT_DIR


def export_products_csv():
    """Экспорт продуктов в CSV с учетом пользовательских правок и BYN-цен."""
    with sqlite3.connect(DB_PATH) as conn:
        ensure_product_overrides_table(conn)
        c = conn.cursor()
        rows = c.execute(
            """
            SELECT p.id, p.name, p.sku, p.section_id, p.price, p.stock, p.vendor,
                 s.name as section_name, p.raw_json, o.custom_name, o.custom_vendor, o.price_override
            FROM products p
            LEFT JOIN sections s ON p.section_id = s.id
            LEFT JOIN product_overrides o ON o.product_id = p.id
            WHERE COALESCE(o.hide_from_export, 0) = 0
            ORDER BY p.id
            """
        ).fetchall()

    with open(EXPORT_DIR / "products.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "id",
            "name",
            "original_name",
            "custom_name",
            "custom_vendor",
            "sku",
            "section_id",
            "section_name",
            "price_byn",
            "currency",
            "source_price_rub",
            "calculated_price_byn",
            "price_override_byn",
            "price_without_vat",
            "vat_amount",
            "markup_percent",
            "distributor_discount",
            "opt_discount",
            "stock",
            "vendor",
            "original_vendor",
            "description",
            "images",
        ])

        for row in rows:
            id_, name, sku, section_id, price, stock, vendor, section_name, raw_json, custom_name, custom_vendor, price_override = row
            raw = safe_json_loads(raw_json, {})
            if is_blocked_export_brand(vendor, raw if isinstance(raw, dict) else {}, name):
                continue
            if not is_allowed_ssd_brand_in_scs_copper(
                section_id, vendor, raw if isinstance(raw, dict) else {}
            ):
                continue
            offer_fields = extract_offer_fields(raw_json)
            pricing = build_export_pricing(price, offer_fields["distributor_discount"], price_override)
            effective = apply_product_overrides(name, pricing["price"], custom_name, vendor, custom_vendor, price_override)
            description = raw.get("description", "") if isinstance(raw, dict) else ""
            pictures = raw.get("pictures", []) if isinstance(raw, dict) else []
            images = ";".join(pictures) if pictures else ""

            writer.writerow([
                id_,
                effective["name"],
                name,
                custom_name,
                custom_vendor,
                sku,
                section_id,
                section_name,
                pricing["price"],
                pricing["currency"],
                pricing["source_price_rub"],
                pricing["calculated_price"],
                pricing["price_override"],
                pricing["price_without_vat"],
                pricing["vat_amount"],
                pricing["markup_percent"],
                offer_fields["distributor_discount"],
                offer_fields["opt_discount"],
                stock,
                effective["vendor"],
                vendor,
                description,
                images,
            ])

    print(f"Exported {len(rows)} products to {EXPORT_DIR / 'products.csv'}")


def export_sections_csv():
    """Экспорт разделов в CSV"""
    with sqlite3.connect(DB_PATH) as conn:
        c = conn.cursor()
        rows = c.execute("SELECT id, name, parent, external_id FROM sections ORDER BY id").fetchall()

    with open(EXPORT_DIR / "sections.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["id", "name", "parent", "external_id"])

        for row in rows:
            writer.writerow(row)

    print(f"Exported {len(rows)} sections to {EXPORT_DIR / 'sections.csv'}")


def main():
    import argparse

    parser = argparse.ArgumentParser(description="Экспорт SSD каталога в CSV")
    parser.add_argument(
        "--output-dir",
        help="Папка для CSV-файлов (по умолчанию ssd-admin-app/export)",
    )
    args = parser.parse_args()

    export_dir = set_export_dir(Path(args.output_dir) if args.output_dir else EXPORT_DIR)
    print(f"Starting CSV export into {export_dir}...")
    export_sections_csv()
    export_products_csv()
    print(f"CSV export complete. Files in '{export_dir}' directory.")


if __name__ == "__main__":
    main()
