from dataclasses import asdict, dataclass
from typing import List, Literal, Optional

HospitalType = Literal["government", "private", "specialist"]


@dataclass(frozen=True)
class DemoHospitalEntry:
    """
    Verified demo hospital entry.
    Note: Intended strictly as a hackathon prototype selection list,
    not an authoritative live directory or emergency service guarantee.
    """

    hospital_id: str
    hospital_name: str
    state: str
    city: str
    locality: Optional[str] = None
    hospital_type: Optional[HospitalType] = None

    def to_dict(self) -> dict:
        return asdict(self)


def _entry(
    hospital_id: str,
    hospital_name: str,
    state: str,
    city: str,
    locality: Optional[str] = None,
    hospital_type: Optional[HospitalType] = None,
) -> DemoHospitalEntry:
    return DemoHospitalEntry(
        hospital_id=hospital_id,
        hospital_name=hospital_name,
        state=state,
        city=city,
        locality=locality,
        hospital_type=hospital_type,
    )


# Centralized hardcoded demo hospital dataset.
# West Bengal covers all four supported cities (Kolkata, Kalyani, Durgapur, Siliguri)
# without duplicate campus aliases, alongside curated Tier-1 Indian city demo entries.
DEMO_HOSPITALS: List[DemoHospitalEntry] = [
    # --- West Bengal: Kolkata ---
    _entry("wb-kol-apollo-multispeciality", "Apollo Multispeciality Hospitals", "West Bengal", "Kolkata", "Kadapara, EM Bypass", "private"),
    _entry("wb-kol-bm-birla-heart", "B.M. Birla Heart Research Centre", "West Bengal", "Kolkata", "Alipore", "specialist"),
    _entry("wb-kol-bp-poddar", "B.P. Poddar Hospital", "West Bengal", "Kolkata", "New Alipore", "private"),
    _entry("wb-kol-br-singh", "B.R. Singh Hospital", "West Bengal", "Kolkata", "Sealdah", "government"),
    _entry("wb-kol-belle-vue", "Belle Vue Clinic", "West Bengal", "Kolkata", "Minto Park", "private"),
    _entry("wb-kol-bhagirathi-neotia-park-st", "Bhagirathi Neotia Woman & Child Care Centre, Park Street", "West Bengal", "Kolkata", "Park Street", "specialist"),
    _entry("wb-kol-cnmc", "Calcutta National Medical College and Hospital", "West Bengal", "Kolkata", "Beniapukur / Park Circus", "government"),
    _entry("wb-kol-stm", "Calcutta School of Tropical Medicine", "West Bengal", "Kolkata", "College Street", "specialist"),
    _entry("wb-kol-charnock", "Charnock Hospital", "West Bengal", "Kolkata", "Teghoria", "private"),
    _entry("wb-kol-cnci", "Chittaranjan National Cancer Institute", "West Bengal", "Kolkata", "Hazra", "specialist"),
    _entry("wb-kol-cmri", "CMRI Hospital (The Calcutta Medical Research Institute)", "West Bengal", "Kolkata", "Alipore", "private"),
    _entry("wb-kol-desun", "Desun Hospital", "West Bengal", "Kolkata", "Kasba, EM Bypass", "private"),
    _entry("wb-kol-eskag-baghbazar", "Eskag Sanjeevani Multispecialty Hospital, Baghbazar", "West Bengal", "Kolkata", "Baghbazar", "private"),
    _entry("wb-kol-fortis-kidney-alipore", "Fortis Hospital & Kidney Institute, Alipore", "West Bengal", "Kolkata", None, "specialist"),
    _entry("wb-kol-fortis-anandapur", "Fortis Hospital, Anandapur", "West Bengal", "Kolkata", "Anandapur", "private"),
    _entry("wb-kol-gd-diabetes", "GD Hospital & Diabetes Institute", "West Bengal", "Kolkata", "Lenin Sarani", "specialist"),
    _entry("wb-kol-ils-dum-dum", "ILS Hospitals, Dum Dum", "West Bengal", "Kolkata", "Dum Dum", "private"),
    _entry("wb-kol-ich", "Institute of Child Health", "West Bengal", "Kolkata", "Park Circus", "specialist"),
    _entry("wb-kol-ink", "Institute of Neurosciences Kolkata", "West Bengal", "Kolkata", "Mullick Bazar", "specialist"),
    _entry("wb-kol-sskm", "IPGME&R and SSKM Hospital", "West Bengal", "Kolkata", "Bhowanipore", "government"),
    _entry("wb-kol-kothari", "Kothari Medical Centre", "West Bengal", "Kolkata", "Alipore", "private"),
    _entry("wb-kol-kpc", "KPC Medical College & Hospital", "West Bengal", "Kolkata", "Jadavpur", "private"),
    _entry("wb-kol-manipal-broadway", "Manipal Hospitals Broadway, Salt Lake", "West Bengal", "Kolkata", "Salt Lake", "private"),
    _entry("wb-kol-manipal-dhakuria", "Manipal Hospitals, Dhakuria", "West Bengal", "Kolkata", "Dhakuria", "private"),
    _entry("wb-kol-manipal-mukundapur", "Manipal Hospitals, Mukundapur", "West Bengal", "Kolkata", "Mukundapur", "private"),
    _entry("wb-kol-mch", "Medical College and Hospital, Kolkata", "West Bengal", "Kolkata", "College Street", "government"),
    _entry("wb-kol-mr-bangur", "MR Bangur Hospital", "West Bengal", "Kolkata", "Tollygunge", "government"),
    _entry("wb-kol-rn-tagore", "Narayana RN Tagore Hospital", "West Bengal", "Kolkata", "Mukundapur", "private"),
    _entry("wb-kol-nrs", "NRS Medical College and Hospital", "West Bengal", "Kolkata", "Sealdah", "government"),
    _entry("wb-kol-peerless", "Peerless Hospital & B.K. Roy Research Centre", "West Bengal", "Kolkata", "Panchasayar", "private"),
    _entry("wb-kol-r-ahmed-dental", "R. Ahmed Dental College & Hospital", "West Bengal", "Kolkata", "Sealdah", "specialist"),
    _entry("wb-kol-rg-kar", "R.G. Kar Medical College and Hospital", "West Bengal", "Kolkata", "Shyambazar", "government"),
    _entry("wb-kol-sambhunath-pandit", "Sambhunath Pandit Hospital", "West Bengal", "Kolkata", "Bhowanipore", "government"),
    _entry("wb-kol-vims-seva-pratishthan", "Vivekananda Institute of Medical Sciences (Ramakrishna Mission Seva Pratishthan)", "West Bengal", "Kolkata", "Ballygunge", "private"),
    _entry("wb-kol-woodlands", "Woodlands Multispeciality Hospital", "West Bengal", "Kolkata", "Alipore", "private"),

    # --- West Bengal: Kalyani ---
    # Note: College of Medicine & JNM Hospital and Jawaharlal Nehru Memorial Hospital share one campus and are merged into one entry.
    _entry("wb-kal-aiims", "All India Institute of Medical Sciences (AIIMS), Kalyani", "West Bengal", "Kalyani", "Basantapur, Kalyani", "government"),
    _entry("wb-kal-com-jnm", "College of Medicine & JNM Hospital", "West Bengal", "Kalyani", "Kalyani", "government"),
    _entry("wb-kal-esi", "ESI Hospital, Kalyani", "West Bengal", "Kalyani", "Kalyani", "government"),
    _entry("wb-kal-gandhi-memorial", "Gandhi Memorial Hospital", "West Bengal", "Kalyani", "Kalyani", "government"),
    _entry("wb-kal-majumder-millennium", "Majumder Millennium Nursing Home & RDC Pvt. Ltd.", "West Bengal", "Kalyani", "Kalyani", "private"),
    _entry("wb-kal-medmax", "Medmax Multispeciality Hospital", "West Bengal", "Kalyani", "Kalyani", "private"),
    _entry("wb-kal-netaji-subhas-sanatorium", "Netaji Subhas Sanatorium, Kalyani", "West Bengal", "Kalyani", "Kalyani", "specialist"),
    _entry("wb-kal-pashupatinath", "Pashupatinath Multispeciality Hospital", "West Bengal", "Kalyani", "Kalyani", "private"),
    _entry("wb-kal-rainbow-specialty", "Rainbow Specialty Hospital", "West Bengal", "Kalyani", "Kalyani", "private"),
    _entry("wb-kal-snr-carnival", "SNR Carnival Hospital", "West Bengal", "Kalyani", "Kalyani", "private"),

    # --- West Bengal: Durgapur ---
    # Note: Bidhannagar Sub-Divisional Hospital and Durgapur Sub-Divisional Hospital represent the same campus in Bidhannagar, Durgapur.
    _entry("wb-dgp-dsp-main", "Durgapur Steel Plant Main Hospital", "West Bengal", "Durgapur", "Steel Township, Durgapur", "government"),
    _entry("wb-dgp-sdh-bidhannagar", "Durgapur Sub-Divisional Hospital", "West Bengal", "Durgapur", "Bidhannagar, Durgapur", "government"),
    _entry("wb-dgp-esi", "ESI Hospital, Durgapur", "West Bengal", "Durgapur", "Bidhannagar, Durgapur", "government"),
    _entry("wb-dgp-gouri-devi", "Gouri Devi Institute of Medical Sciences & Hospital", "West Bengal", "Durgapur", "Rajbandh, near Durgapur", "private"),
    _entry("wb-dgp-healthworld", "Healthworld Hospitals", "West Bengal", "Durgapur", "City Centre, Durgapur", "private"),
    _entry("wb-dgp-iq-city", "IQ City Medical College Hospital", "West Bengal", "Durgapur", "Sovapur, Durgapur", "private"),
    _entry("wb-dgp-sanaka", "Sanaka Hospital (Shri Ramkrishna Institute of Medical Sciences)", "West Bengal", "Durgapur", "Malandighi, Kanksa, near Durgapur", "private"),
    _entry("wb-dgp-mission", "The Mission Hospital", "West Bengal", "Durgapur", "Bidhannagar, Durgapur", "private"),
    _entry("wb-dgp-vivekananda", "Vivekananda Hospital, Durgapur", "West Bengal", "Durgapur", "Bidhannagar, Durgapur", "private"),

    # --- West Bengal: Siliguri ---
    # Note: Siliguri Sub-Divisional Hospital was upgraded to Siliguri District Hospital (same campus).
    _entry("wb-slg-anandaloke", "Anandaloke Multispeciality Hospital", "West Bengal", "Siliguri", "Sevoke Road, Siliguri", "private"),
    _entry("wb-slg-desun", "Desun Hospital, Siliguri", "West Bengal", "Siliguri", "Kawakhali, near Siliguri", "private"),
    _entry("wb-slg-maharaja-agrasen", "Maharaja Agrasen Hospital, Siliguri", "West Bengal", "Siliguri", "Fulbari, near Siliguri", "private"),
    _entry("wb-slg-manipal", "Manipal Hospitals, Siliguri", "West Bengal", "Siliguri", "Pradhan Nagar, Siliguri", "private"),
    _entry("wb-slg-neotia-getwel", "Neotia Getwel Multispecialty Hospital", "West Bengal", "Siliguri", "Uttorayon, Matigara, near Siliguri", "private"),
    _entry("wb-slg-nbmc", "North Bengal Medical College & Hospital", "West Bengal", "Siliguri", "Sushrutanagar, near Siliguri", "government"),
    _entry("wb-slg-nb-neuro", "North Bengal Neuro Centre", "West Bengal", "Siliguri", "Siliguri", "specialist"),
    _entry("wb-slg-district-hospital", "Siliguri District Hospital", "West Bengal", "Siliguri", "Hakim Para, Siliguri", "government"),

    # --- Delhi: New Delhi ---
    _entry("dl-nd-aiims", "All India Institute of Medical Sciences (AIIMS), New Delhi", "Delhi", "New Delhi", "Ansari Nagar", "government"),
    _entry("dl-nd-blk-max", "BLK-Max Super Speciality Hospital", "Delhi", "New Delhi", "Pusa Road", "private"),
    _entry("dl-nd-rml", "Dr. Ram Manohar Lohia Hospital", "Delhi", "New Delhi", "Baba Kharak Singh Marg", "government"),
    _entry("dl-nd-gb-pant", "G.B. Pant Institute of Postgraduate Medical Education & Research", "Delhi", "New Delhi", "Jawaharlal Nehru Marg", "specialist"),
    _entry("dl-nd-indraprastha-apollo", "Indraprastha Apollo Hospitals", "Delhi", "New Delhi", "Sarita Vihar", "private"),
    _entry("dl-nd-lhmc", "Lady Hardinge Medical College & Smt. Sucheta Kriplani Hospital", "Delhi", "New Delhi", "Connaught Place", "government"),
    _entry("dl-nd-lnjp", "Lok Nayak Hospital", "Delhi", "New Delhi", "Jawaharlal Nehru Marg", "government"),
    _entry("dl-nd-max-saket", "Max Super Speciality Hospital, Saket", "Delhi", "New Delhi", "Saket", "private"),
    _entry("dl-nd-safdarjung", "Safdarjung Hospital", "Delhi", "New Delhi", "Ansari Nagar", "government"),
    _entry("dl-nd-ganga-ram", "Sir Ganga Ram Hospital", "Delhi", "New Delhi", "Rajinder Nagar", "private"),

    # --- Karnataka: Bengaluru ---
    _entry("ka-blr-apollo-bannerghatta", "Apollo Hospitals, Bannerghatta Road", "Karnataka", "Bengaluru", "Bannerghatta Road", "private"),
    _entry("ka-blr-bowring", "Bowring and Lady Curzon Hospital", "Karnataka", "Bengaluru", "Shivajinagar", "government"),
    _entry("ka-blr-kidwai", "Kidwai Memorial Institute of Oncology", "Karnataka", "Bengaluru", "Hosur Road", "specialist"),
    _entry("ka-blr-ramaiah", "M.S. Ramaiah Memorial Hospital", "Karnataka", "Bengaluru", "Mathikere", "private"),
    _entry("ka-blr-manipal-old-airport", "Manipal Hospital, Old Airport Road", "Karnataka", "Bengaluru", "HAL Old Airport Road", "private"),
    _entry("ka-blr-narayana-cardiac", "Narayana Institute of Cardiac Sciences", "Karnataka", "Bengaluru", "Bommasandra", "specialist"),
    _entry("ka-blr-nimhans", "National Institute of Mental Health and Neurosciences (NIMHANS)", "Karnataka", "Bengaluru", "Hosur Road", "specialist"),
    _entry("ka-blr-jayadeva", "Sri Jayadeva Institute of Cardiovascular Sciences & Research", "Karnataka", "Bengaluru", "Jayanagar", "specialist"),
    _entry("ka-blr-st-johns", "St. John's Medical College Hospital", "Karnataka", "Bengaluru", "Koramangala", "private"),
    _entry("ka-blr-victoria", "Victoria Hospital (BMCRI)", "Karnataka", "Bengaluru", "K.R. Market", "government"),

    # --- Maharashtra: Mumbai ---
    _entry("mh-bom-breach-candy", "Breach Candy Hospital", "Maharashtra", "Mumbai", "Breach Candy", "private"),
    _entry("mh-bom-byl-nair", "BYL Nair Charitable Hospital", "Maharashtra", "Mumbai", "Mumbai Central", "government"),
    _entry("mh-bom-jaslok", "Jaslok Hospital & Research Centre", "Maharashtra", "Mumbai", "Pedder Road", "private"),
    _entry("mh-bom-kem", "King Edward Memorial (KEM) Hospital", "Maharashtra", "Mumbai", "Parel", "government"),
    _entry("mh-bom-kokilaben", "Kokilaben Dhirubhai Ambani Hospital", "Maharashtra", "Mumbai", "Andheri West", "private"),
    _entry("mh-bom-lilavati", "Lilavati Hospital and Research Centre", "Maharashtra", "Mumbai", "Bandra West", "private"),
    _entry("mh-bom-sion", "Lokmanya Tilak Municipal General (Sion) Hospital", "Maharashtra", "Mumbai", "Sion", "government"),
    _entry("mh-bom-nanavati-max", "Nanavati Max Super Speciality Hospital", "Maharashtra", "Mumbai", "Vile Parle West", "private"),
    _entry("mh-bom-hinduja-mahim", "P.D. Hinduja Hospital & Medical Research Centre", "Maharashtra", "Mumbai", "Mahim", "private"),
    _entry("mh-bom-jj", "Sir J.J. Group of Hospitals", "Maharashtra", "Mumbai", "Byculla", "government"),
    _entry("mh-bom-tata-memorial", "Tata Memorial Hospital", "Maharashtra", "Mumbai", "Parel", "specialist"),

    # --- Maharashtra: Pune ---
    _entry("mh-pnq-bharati", "Bharati Hospital & Research Centre", "Maharashtra", "Pune", "Katraj", "private"),
    _entry("mh-pnq-deenanath", "Deenanath Mangeshkar Hospital", "Maharashtra", "Pune", "Erandwane", "private"),
    _entry("mh-pnq-jehangir", "Jehangir Hospital", "Maharashtra", "Pune", "Sassoon Road", "private"),
    _entry("mh-pnq-kem", "KEM Hospital, Pune", "Maharashtra", "Pune", "Rasta Peth", "private"),
    _entry("mh-pnq-ruby-hall", "Ruby Hall Clinic", "Maharashtra", "Pune", "Sassoon Road", "private"),
    _entry("mh-pnq-sahyadri-deccan", "Sahyadri Super Speciality Hospital, Deccan Gymkhana", "Maharashtra", "Pune", "Deccan Gymkhana", "private"),
    _entry("mh-pnq-sassoon", "Sassoon General Hospital", "Maharashtra", "Pune", "Somwar Peth", "government"),

    # --- Tamil Nadu: Chennai ---
    _entry("tn-maa-apollo-greams", "Apollo Hospitals, Greams Road", "Tamil Nadu", "Chennai", "Greams Road", "private"),
    _entry("tn-maa-cancer-inst-adyar", "Cancer Institute (WIA), Adyar", "Tamil Nadu", "Chennai", "Adyar", "specialist"),
    _entry("tn-maa-fortis-malar", "Fortis Malar Hospital", "Tamil Nadu", "Chennai", "Adyar", "private"),
    _entry("tn-maa-kilpauk", "Government Kilpauk Medical College Hospital", "Tamil Nadu", "Chennai", "Kilpauk", "government"),
    _entry("tn-maa-stanley", "Government Stanley Medical College Hospital", "Tamil Nadu", "Chennai", "Royapuram", "government"),
    _entry("tn-maa-ich-egmore", "Institute of Child Health and Hospital for Children", "Tamil Nadu", "Chennai", "Egmore", "specialist"),
    _entry("tn-maa-miot", "MIOT International", "Tamil Nadu", "Chennai", "Manapakkam", "private"),
    _entry("tn-maa-rgggh", "Rajiv Gandhi Government General Hospital", "Tamil Nadu", "Chennai", "Park Town", "government"),
    _entry("tn-maa-sankara-nethralaya", "Sankara Nethralaya", "Tamil Nadu", "Chennai", "Nungambakkam", "specialist"),
    _entry("tn-maa-sri-ramachandra", "Sri Ramachandra Medical Centre", "Tamil Nadu", "Chennai", "Porur", "private"),

    # --- Telangana: Hyderabad ---
    _entry("tg-hyd-aig", "AIG Hospitals, Gachibowli", "Telangana", "Hyderabad", "Gachibowli", "private"),
    _entry("tg-hyd-apollo-jubilee", "Apollo Hospitals, Jubilee Hills", "Telangana", "Hyderabad", "Jubilee Hills", "private"),
    _entry("tg-hyd-gandhi", "Gandhi Hospital", "Telangana", "Hyderabad", "Musheerabad", "government"),
    _entry("tg-hyd-kims-secunderabad", "KIMS Hospitals, Secunderabad", "Telangana", "Hyderabad", "Secunderabad", "private"),
    _entry("tg-hyd-lv-prasad", "L V Prasad Eye Institute", "Telangana", "Hyderabad", "Banjara Hills", "specialist"),
    _entry("tg-hyd-mnj-oncology", "MNJ Institute of Oncology & Regional Cancer Centre", "Telangana", "Hyderabad", "Red Hills", "specialist"),
    _entry("tg-hyd-nims", "Nizam's Institute of Medical Sciences (NIMS)", "Telangana", "Hyderabad", "Panjagutta", "government"),
    _entry("tg-hyd-osmania", "Osmania General Hospital", "Telangana", "Hyderabad", "Afzal Gunj", "government"),
    _entry("tg-hyd-yashoda-somajiguda", "Yashoda Hospitals, Somajiguda", "Telangana", "Hyderabad", "Somajiguda", "private"),
]
