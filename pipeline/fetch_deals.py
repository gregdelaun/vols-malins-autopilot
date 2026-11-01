"""Récupère les meilleurs aller-retour depuis BRU/CRL via l'API officielle Travelpayouts (Aviasales).
Sans TRAVELPAYOUTS_TOKEN -> données de démo (data/sample_deals.json)."""
import json, os, sys, urllib.parse, urllib.request
from datetime import date, timedelta
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOKEN = os.environ.get("TRAVELPAYOUTS_TOKEN")
MARKER = os.environ.get("TRAVELPAYOUTS_MARKER", "")
ORIGINS = ["BRU", "CRL"]

def fetch_live():
    deals = []
    month = date.today() + timedelta(days=7)
    for origin in ORIGINS:
        for m in (month