# Scholaria blind test: 30 student profiles

Fictional students, 5 per university. Type each one into Scholaria's /check form and note what Scholaria shows. **Don't open [answer-key.md](answer-key.md) until you've run all 30** (or at least all 5 for a university), so the test stays blind. Results: [../blind-test.md](../blind-test.md).

How to run each profile:
1. Start a timer, open /check, fill the fields in the order below. Open "More details (optional)" for first degree, housing, race, cluster and GPA. A blank cell means skip that field.
2. Submit. Stop the timer when the results page has loaded (note the AI step separately if it loads later).
3. Copy the top 5 from **both** tabs (Bursaries & grants, Scholarships) into the comparison sheet, in order.

Gender, race, housing and cluster use the form's exact option labels. Programme names are the exact names in the programme picker. Household income is gross monthly, before CPF.

## Quick table

| ID | Uni | Yr | Programme | Citizenship | Mode | Gender | Income | HH | PCI | Race | Edge case |
|---|---|---|---|---|---|---|---|---|---|---|---|
| NUS-1 | NUS | 1 | Computer Science | SG Citizen | full-time | Male | 2,400 | 5 | 480 | Malay | Low-income Malay freshman in Computing |
| NUS-2 | NUS | 3 | Nursing | SG Citizen | full-time | Female | 7,000 | 4 | 1,750 | Indian | Gross PCI just above community-bursary caps (nett PCI is under) |
| NUS-3 | NUS | 2 | Business Administration | SG PR | full-time | Female | 4,500 | 3 | 1,500 | Chinese | PR: no government bursary; GPA just under 4.0 |
| NUS-4 | NUS | 1 | Mechanical Engineering | International Student | full-time | Male | 1,200 | 4 | 300 | (skip) | International, ASEAN, very low income, freshman |
| NUS-5 | NUS | 4 | Law | SG Citizen | full-time | Male | 25,000 | 4 | 6,250 | Chinese | High income: merit only |
| NTU-1 | NTU | 1 | Electrical and Electronic Engineering | SG Citizen | full-time | Female | 3,000 | 4 | 750 | Chinese | Freshman at the HECB Tier 1 / NTU Opportunity Grant line |
| NTU-2 | NTU | 2 | Psychology | SG Citizen | full-time | Female | 5,200 | 4 | 1,300 | Malay | Malay, HECB Tier 2, Year 2 |
| NTU-3 | NTU | 3 | Computer Science | International Student | full-time | Male | 6,000 | 4 | 1,500 | Chinese | International in Year 3: freshman-only scholarships should not appear |
| NTU-4 | NTU | 1 | Sociology | SG Citizen | full-time | Male | 0 | 3 | 0 | Indian | Zero household income |
| NTU-5 | NTU | 2 | Aerospace Engineering | SG Citizen | full-time | Male | 9,000 | 3 | 3,000 | Eurasian | PCI says HEB Tier 2 but GHI says Tier 1 (tests the 'or') |
| SMU-1 | SMU | 1 | Accountancy | SG Citizen | full-time | Female | 2,800 | 4 | 700 | Chinese | Low-income freshman, 3-room HDB |
| SMU-2 | SMU | 2 | Computer Science | SG Citizen | full-time | Male | 4,000 | 5 | 800 | Malay | Malay, low income, Year 2 |
| SMU-3 | SMU | 3 | Law | SG PR | full-time | Female | 8,000 | 4 | 2,000 | Indian | PR, Indian, PCI right at SINDA's nett cap |
| SMU-4 | SMU | 1 | Business Management | International Student | full-time | Female | 3,000 | 4 | 750 | (skip) | International ASEAN freshman |
| SMU-5 | SMU | 2 | Economics | SG Citizen | full-time | Male | 18,000 | 3 | 6,000 | Chinese | High income, strong GPA |
| SUTD-1 | SUTD | 1 | Computer Science and Design | SG Citizen | full-time | Male | 3,600 | 4 | 900 | Chinese | Low-income freshman, 4-room HDB |
| SUTD-2 | SUTD | 2 | Engineering Product Development | SG Citizen | full-time | Female | 2,000 | 4 | 500 | Malay | Female in tech, Malay, very low income |
| SUTD-3 | SUTD | 3 | Architecture and Sustainable Design | SG PR | full-time | Female | 5,000 | 4 | 1,250 | Chinese | PR, middle income |
| SUTD-4 | SUTD | 1 | Design and Artificial Intelligence | International Student | full-time | Male | 2,500 | 5 | 500 | Indian | International, non-ASEAN, low income |
| SUTD-5 | SUTD | 2 | Engineering Systems and Design | SG Citizen | full-time | Female | 12,000 | 4 | 3,000 | Other | Top of HEB range, private property (blocks some grants), female in tech |
| SIT-1 | SIT | 1 | Information and Communications Technology (Software Engineering) | SG Citizen | full-time | Male | 2,800 | 4 | 700 | Chinese | Fits Forward SITizen exactly (Year 1, PCI 700) |
| SIT-2 | SIT | 2 | Nursing | SG Citizen | full-time | Female | 4,800 | 4 | 1,200 | Malay | Malay nursing student, PCI 1,200 |
| SIT-3 | SIT | 3 | Electrical and Electronic Engineering (CSM pathway for working adults) | SG Citizen | part-time | Male | 6,500 | 3 | 2,167 | Indian | Part-time working adult |
| SIT-4 | SIT | 2 | Food Technology | SG PR | full-time | Female | 3,500 | 5 | 700 | Chinese | PR, low income, programme-specific awards |
| SIT-5 | SIT | 1 | Hospitality Business | SG Citizen | full-time | Female | 9,500 | 5 | 1,900 | Eurasian | Eurasian, middle income, just above several caps |
| SUSS-1 | SUSS | 1 | Social Work | SG Citizen | full-time | Female | 2,200 | 4 | 550 | Malay | Low-income Malay, Social Work (many BSW awards) |
| SUSS-2 | SUSS | 2 | Accountancy | SG Citizen | part-time | Male | 5,500 | 3 | 1,833 | Chinese | Part-time SECOND degree (HEB should not apply) |
| SUSS-3 | SUSS | 3 | Early Childhood Education | SG Citizen | part-time | Female | 3,800 | 4 | 950 | Indian | Part-time, low income, Indian (SINDA is full-time only) |
| SUSS-4 | SUSS | 1 | Business Analytics | SG PR | full-time | Male | 4,200 | 4 | 1,050 | Other | PR, PCI 1,050 (just above several 1,000 caps) |
| SUSS-5 | SUSS | 2 | Finance | SG Citizen | full-time | Male | 2,600 | 6 | 433 | Chinese | Very low PCI, good GPA |

## Profiles in form order

### NUS-1
_Low-income Malay freshman in Computing_

| Field | Value |
|---|---|
| University | NUS |
| Year of study | Year 1 |
| Programme | Computer Science |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 2400 |
| Household size | 5 |
| (PCI shown by the form) | S$480 |
| First degree? | Yes |
| Housing type | HDB 3 room |
| Race | Malay |
| Course cluster |  |
| GPA |  |
| Anything else about you | Robotics CCA in JC, tutors younger siblings |

### NUS-2
_Gross PCI just above community-bursary caps (nett PCI is under)_

| Field | Value |
|---|---|
| University | NUS |
| Year of study | Year 3 |
| Programme | Nursing |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 7000 |
| Household size | 4 |
| (PCI shown by the form) | S$1,750 |
| First degree? | Yes |
| Housing type | HDB 4 room |
| Race | Indian |
| Course cluster |  |
| GPA | 4.1 / 5.00 |
| Anything else about you | Volunteers at a nursing home monthly |

### NUS-3
_PR: no government bursary; GPA just under 4.0_

| Field | Value |
|---|---|
| University | NUS |
| Year of study | Year 2 |
| Programme | Business Administration |
| Citizenship | Singapore Permanent Resident |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 4500 |
| Household size | 3 |
| (PCI shown by the form) | S$1,500 |
| First degree? | Yes |
| Housing type | HDB 5 room / Executive |
| Race | Chinese |
| Course cluster |  |
| GPA | 3.9 / 5.00 |
| Anything else about you |  |

### NUS-4
_International, ASEAN, very low income, freshman_

| Field | Value |
|---|---|
| University | NUS |
| Year of study | Year 1 |
| Programme | Mechanical Engineering |
| Citizenship | International Student |
| Nationality | Vietnam |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 1200 |
| Household size | 4 |
| (PCI shown by the form) | S$300 |
| First degree? | Yes |
| Housing type |  |
| Race |  |
| Course cluster |  |
| GPA |  |
| Anything else about you | National physics olympiad finalist |

### NUS-5
_High income: merit only_

| Field | Value |
|---|---|
| University | NUS |
| Year of study | Year 4 |
| Programme | Law |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 25000 |
| Household size | 4 |
| (PCI shown by the form) | S$6,250 |
| First degree? | Yes |
| Housing type | Private property |
| Race | Chinese |
| Course cluster |  |
| GPA | 4.6 / 5.00 |
| Anything else about you | Moot court team, law review editor |

### NTU-1
_Freshman at the HECB Tier 1 / NTU Opportunity Grant line_

| Field | Value |
|---|---|
| University | NTU |
| Year of study | Year 1 |
| Programme | Electrical and Electronic Engineering |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 3000 |
| Household size | 4 |
| (PCI shown by the form) | S$750 |
| First degree? | Yes |
| Housing type | HDB 3 room |
| Race | Chinese |
| Course cluster |  |
| GPA |  |
| Anything else about you |  |

### NTU-2
_Malay, HECB Tier 2, Year 2_

| Field | Value |
|---|---|
| University | NTU |
| Year of study | Year 2 |
| Programme | Psychology |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 5200 |
| Household size | 4 |
| (PCI shown by the form) | S$1,300 |
| First degree? | Yes |
| Housing type | HDB 4 room |
| Race | Malay |
| Course cluster |  |
| GPA | 3.6 / 5.00 |
| Anything else about you | Peer helper in hall |

### NTU-3
_International in Year 3: freshman-only scholarships should not appear_

| Field | Value |
|---|---|
| University | NTU |
| Year of study | Year 3 |
| Programme | Computer Science |
| Citizenship | International Student |
| Nationality | Malaysia |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 6000 |
| Household size | 4 |
| (PCI shown by the form) | S$1,500 |
| First degree? | Yes |
| Housing type |  |
| Race | Chinese |
| Course cluster |  |
| GPA | 4.3 / 5.00 |
| Anything else about you | Hackathon winner, TA for a programming course |

### NTU-4
_Zero household income_

| Field | Value |
|---|---|
| University | NTU |
| Year of study | Year 1 |
| Programme | Sociology |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 0 |
| Household size | 3 |
| (PCI shown by the form) | S$0 |
| First degree? | Yes |
| Housing type | HDB 1-2 room |
| Race | Indian |
| Course cluster |  |
| GPA |  |
| Anything else about you | Parent recently retrenched |

### NTU-5
_PCI says HEB Tier 2 but GHI says Tier 1 (tests the 'or')_

| Field | Value |
|---|---|
| University | NTU |
| Year of study | Year 2 |
| Programme | Aerospace Engineering |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 9000 |
| Household size | 3 |
| (PCI shown by the form) | S$3,000 |
| First degree? | Yes |
| Housing type | HDB 5 room / Executive |
| Race | Eurasian |
| Course cluster |  |
| GPA | 4.5 / 5.00 |
| Anything else about you | Drone club lead |

### SMU-1
_Low-income freshman, 3-room HDB_

| Field | Value |
|---|---|
| University | SMU |
| Year of study | Year 1 |
| Programme | Accountancy |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 2800 |
| Household size | 4 |
| (PCI shown by the form) | S$700 |
| First degree? | Yes |
| Housing type | HDB 3 room |
| Race | Chinese |
| Course cluster |  |
| GPA |  |
| Anything else about you |  |

### SMU-2
_Malay, low income, Year 2_

| Field | Value |
|---|---|
| University | SMU |
| Year of study | Year 2 |
| Programme | Computer Science |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 4000 |
| Household size | 5 |
| (PCI shown by the form) | S$800 |
| First degree? | Yes |
| Housing type | HDB 4 room |
| Race | Malay |
| Course cluster |  |
| GPA | 3.5 / 4.00 |
| Anything else about you | Coding club exco |

### SMU-3
_PR, Indian, PCI right at SINDA's nett cap_

| Field | Value |
|---|---|
| University | SMU |
| Year of study | Year 3 |
| Programme | Law |
| Citizenship | Singapore Permanent Resident |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 8000 |
| Household size | 4 |
| (PCI shown by the form) | S$2,000 |
| First degree? | Yes |
| Housing type | HDB 5 room / Executive |
| Race | Indian |
| Course cluster |  |
| GPA | 3.7 / 4.00 |
| Anything else about you | Pro bono clinic |

### SMU-4
_International ASEAN freshman_

| Field | Value |
|---|---|
| University | SMU |
| Year of study | Year 1 |
| Programme | Business Management |
| Citizenship | International Student |
| Nationality | Indonesia |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 3000 |
| Household size | 4 |
| (PCI shown by the form) | S$750 |
| First degree? | Yes |
| Housing type |  |
| Race |  |
| Course cluster |  |
| GPA |  |
| Anything else about you | Student council president in high school |

### SMU-5
_High income, strong GPA_

| Field | Value |
|---|---|
| University | SMU |
| Year of study | Year 2 |
| Programme | Economics |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 18000 |
| Household size | 3 |
| (PCI shown by the form) | S$6,000 |
| First degree? | Yes |
| Housing type | Private property |
| Race | Chinese |
| Course cluster |  |
| GPA | 3.9 / 4.00 |
| Anything else about you |  |

### SUTD-1
_Low-income freshman, 4-room HDB_

| Field | Value |
|---|---|
| University | SUTD |
| Year of study | Year 1 |
| Programme | Computer Science and Design |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 3600 |
| Household size | 4 |
| (PCI shown by the form) | S$900 |
| First degree? | Yes |
| Housing type | HDB 4 room |
| Race | Chinese |
| Course cluster |  |
| GPA |  |
| Anything else about you | Poly hackathon team, makerspace volunteer |

### SUTD-2
_Female in tech, Malay, very low income_

| Field | Value |
|---|---|
| University | SUTD |
| Year of study | Year 2 |
| Programme | Engineering Product Development |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 2000 |
| Household size | 4 |
| (PCI shown by the form) | S$500 |
| First degree? | Yes |
| Housing type | HDB 1-2 room |
| Race | Malay |
| Course cluster |  |
| GPA | 4.0 / 5.00 |
| Anything else about you | Women in engineering outreach lead |

### SUTD-3
_PR, middle income_

| Field | Value |
|---|---|
| University | SUTD |
| Year of study | Year 3 |
| Programme | Architecture and Sustainable Design |
| Citizenship | Singapore Permanent Resident |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 5000 |
| Household size | 4 |
| (PCI shown by the form) | S$1,250 |
| First degree? | Yes |
| Housing type | HDB 4 room |
| Race | Chinese |
| Course cluster |  |
| GPA | 4.2 / 5.00 |
| Anything else about you |  |

### SUTD-4
_International, non-ASEAN, low income_

| Field | Value |
|---|---|
| University | SUTD |
| Year of study | Year 1 |
| Programme | Design and Artificial Intelligence |
| Citizenship | International Student |
| Nationality | India |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 2500 |
| Household size | 5 |
| (PCI shown by the form) | S$500 |
| First degree? | Yes |
| Housing type |  |
| Race | Indian |
| Course cluster |  |
| GPA |  |
| Anything else about you |  |

### SUTD-5
_Top of HEB range, private property (blocks some grants), female in tech_

| Field | Value |
|---|---|
| University | SUTD |
| Year of study | Year 2 |
| Programme | Engineering Systems and Design |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 12000 |
| Household size | 4 |
| (PCI shown by the form) | S$3,000 |
| First degree? | Yes |
| Housing type | Private property |
| Race | Other |
| Course cluster |  |
| GPA | 4.7 / 5.00 |
| Anything else about you | Led a women-in-tech hackathon |

### SIT-1
_Fits Forward SITizen exactly (Year 1, PCI 700)_

| Field | Value |
|---|---|
| University | SIT |
| Year of study | Year 1 |
| Programme | Information and Communications Technology (Software Engineering) |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 2800 |
| Household size | 4 |
| (PCI shown by the form) | S$700 |
| First degree? | Yes |
| Housing type | HDB 3 room |
| Race | Chinese |
| Course cluster | Infocomm Technology |
| GPA |  |
| Anything else about you |  |

### SIT-2
_Malay nursing student, PCI 1,200_

| Field | Value |
|---|---|
| University | SIT |
| Year of study | Year 2 |
| Programme | Nursing |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 4800 |
| Household size | 4 |
| (PCI shown by the form) | S$1,200 |
| First degree? | Yes |
| Housing type | HDB 4 room |
| Race | Malay |
| Course cluster | Health and Social Sciences |
| GPA | 3.8 / 5.00 |
| Anything else about you | Volunteers with elderly befriending |

### SIT-3
_Part-time working adult_

| Field | Value |
|---|---|
| University | SIT |
| Year of study | Year 3 |
| Programme | Electrical and Electronic Engineering (CSM pathway for working adults) |
| Citizenship | Singapore Citizen |
| Study mode | part-time |
| Gender | Male |
| Monthly household income (S$) | 6500 |
| Household size | 3 |
| (PCI shown by the form) | S$2,167 |
| First degree? | Yes |
| Housing type | HDB 4 room |
| Race | Indian |
| Course cluster | Engineering |
| GPA | 3.5 / 5.00 |
| Anything else about you | Works full-time as a technician, self-sponsored |

### SIT-4
_PR, low income, programme-specific awards_

| Field | Value |
|---|---|
| University | SIT |
| Year of study | Year 2 |
| Programme | Food Technology |
| Citizenship | Singapore Permanent Resident |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 3500 |
| Household size | 5 |
| (PCI shown by the form) | S$700 |
| First degree? | Yes |
| Housing type | HDB 3 room |
| Race | Chinese |
| Course cluster | Food, Chemical and Biotechnology |
| GPA | 4.1 / 5.00 |
| Anything else about you |  |

### SIT-5
_Eurasian, middle income, just above several caps_

| Field | Value |
|---|---|
| University | SIT |
| Year of study | Year 1 |
| Programme | Hospitality Business |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 9500 |
| Household size | 5 |
| (PCI shown by the form) | S$1,900 |
| First degree? | Yes |
| Housing type | HDB 5 room / Executive |
| Race | Eurasian |
| Course cluster | Business, Communication and Design |
| GPA |  |
| Anything else about you |  |

### SUSS-1
_Low-income Malay, Social Work (many BSW awards)_

| Field | Value |
|---|---|
| University | SUSS |
| Year of study | Year 1 |
| Programme | Social Work |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Female |
| Monthly household income (S$) | 2200 |
| Household size | 4 |
| (PCI shown by the form) | S$550 |
| First degree? | Yes |
| Housing type | HDB 3 room |
| Race | Malay |
| Course cluster |  |
| GPA |  |
| Anything else about you | Youth volunteer at a family service centre |

### SUSS-2
_Part-time SECOND degree (HEB should not apply)_

| Field | Value |
|---|---|
| University | SUSS |
| Year of study | Year 2 |
| Programme | Accountancy |
| Citizenship | Singapore Citizen |
| Study mode | part-time |
| Gender | Male |
| Monthly household income (S$) | 5500 |
| Household size | 3 |
| (PCI shown by the form) | S$1,833 |
| First degree? | No |
| Housing type | HDB 4 room |
| Race | Chinese |
| Course cluster |  |
| GPA | 3.2 / 5.00 |
| Anything else about you | Works as an accounts executive |

### SUSS-3
_Part-time, low income, Indian (SINDA is full-time only)_

| Field | Value |
|---|---|
| University | SUSS |
| Year of study | Year 3 |
| Programme | Early Childhood Education |
| Citizenship | Singapore Citizen |
| Study mode | part-time |
| Gender | Female |
| Monthly household income (S$) | 3800 |
| Household size | 4 |
| (PCI shown by the form) | S$950 |
| First degree? | Yes |
| Housing type | HDB 4 room |
| Race | Indian |
| Course cluster |  |
| GPA | 3.9 / 5.00 |
| Anything else about you | Preschool teacher |

### SUSS-4
_PR, PCI 1,050 (just above several 1,000 caps)_

| Field | Value |
|---|---|
| University | SUSS |
| Year of study | Year 1 |
| Programme | Business Analytics |
| Citizenship | Singapore Permanent Resident |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 4200 |
| Household size | 4 |
| (PCI shown by the form) | S$1,050 |
| First degree? | Yes |
| Housing type | HDB 4 room |
| Race | Other |
| Course cluster |  |
| GPA |  |
| Anything else about you |  |

### SUSS-5
_Very low PCI, good GPA_

| Field | Value |
|---|---|
| University | SUSS |
| Year of study | Year 2 |
| Programme | Finance |
| Citizenship | Singapore Citizen |
| Study mode | full-time |
| Gender | Male |
| Monthly household income (S$) | 2600 |
| Household size | 6 |
| (PCI shown by the form) | S$433 |
| First degree? | Yes |
| Housing type | HDB 3 room |
| Race | Chinese |
| Course cluster |  |
| GPA | 3.7 / 5.00 |
| Anything else about you | Investment club treasurer |
