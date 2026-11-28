"""Deterministic, fictional aviation network and airport activity datasets.

Coordinates are real airport approximate locations; corridors, weather costs,
flights, separation times and slots are SIMULATED for teaching purposes.
"""
from __future__ import annotations
from dataclasses import dataclass, asdict
from math import radians, sin, cos, atan2, sqrt
import random

# code, city, latitude, longitude, kind
AIRPORT_ROWS = [
    ('MAA','Chennai',12.9941,80.1709,'hub'),
    ('BLR','Bengaluru',13.1986,77.7066,'hub'),
    ('HYD','Hyderabad',17.2403,78.4294,'hub'),
    ('BOM','Mumbai',19.0896,72.8656,'hub'),
    ('DEL','New Delhi',28.5562,77.1000,'hub'),
    ('CCU','Kolkata',22.6547,88.4467,'hub'),
    ('COK','Kochi',10.1520,76.4019,'regional'),
    ('TRV','Thiruvananthapuram',8.4821,76.9201,'regional'),
    ('GOI','Goa',15.3808,73.8314,'regional'),
    ('AMD','Ahmedabad',23.0772,72.6347,'regional'),
    ('PNQ','Pune',18.5822,73.9197,'regional'),
    ('LKO','Lucknow',26.7606,80.8893,'regional'),
    ('JAI','Jaipur',26.8242,75.8122,'regional'),
    ('IXM','Madurai',9.8345,78.0934,'regional'),
    ('CJB','Coimbatore',11.0300,77.0434,'regional'),
    ('VTZ','Visakhapatnam',17.7212,83.2245,'regional'),
    ('BBI','Bhubaneswar',20.2444,85.8178,'regional'),
    ('PAT','Patna',25.5913,85.0880,'regional'),
    ('IXC','Chandigarh',30.6735,76.7885,'regional'),
    ('GAU','Guwahati',26.1061,91.5859,'regional'),
    ('SIN','Singapore',1.3644,103.9915,'international'),
    ('DXB','Dubai',25.2532,55.3657,'international'),
    ('DOH','Doha',25.2731,51.6081,'international'),
    ('CMB','Colombo',7.1808,79.8841,'international'),
    ('KUL','Kuala Lumpur',2.7456,101.7072,'international'),
    ('BKK','Bangkok',13.6900,100.7501,'international'),
    # Additional plausible global gateway locations for the fictional flight-corridor graph.
    ('LHR','London',51.47,-0.454,'international'),
    ('CDG','Paris',49.0097,2.5479,'international'),
    ('FRA','Frankfurt',50.0389,8.5622,'international'),
    ('AMS','Amsterdam',52.31,4.77,'international'),
    ('MAD','Madrid',40.472,-3.561,'international'),
    ('FCO','Rome',41.80,12.24,'international'),
    ('ZRH','Zurich',47.46,8.55,'international'),
    ('IST','Istanbul',41.275,28.752,'international'),
    ('ATH','Athens',37.94,23.944,'international'),
    ('VIE','Vienna',48.11,16.57,'international'),
    ('PRG','Prague',50.10,14.26,'international'),
    ('WAW','Warsaw',52.166,20.967,'international'),
    ('ARN','Stockholm',59.65,17.93,'international'),
    ('OSL','Oslo',60.19,11.10,'international'),
    ('HEL','Helsinki',60.31,24.96,'international'),
    ('DUB','Dublin',53.43,-6.25,'international'),
    ('CAI','Cairo',30.12,31.40,'international'),
    ('ADD','Addis Ababa',8.98,38.79,'international'),
    ('NBO','Nairobi',-1.32,36.93,'international'),
    ('JNB','Johannesburg',-26.14,28.25,'international'),
    ('CPT','Cape Town',-33.97,18.60,'international'),
    ('LOS','Lagos',6.58,3.32,'international'),
    ('CMN','Casablanca',33.37,-7.59,'international'),
    ('RUH','Riyadh',24.95,46.70,'international'),
    ('JED','Jeddah',21.68,39.16,'international'),
    ('MCT','Muscat',23.59,58.28,'international'),
    ('AUH','Abu Dhabi',24.43,54.65,'international'),
    ('KWI','Kuwait City',29.23,47.97,'international'),
    ('BAH','Manama',26.27,50.63,'international'),
    ('DAC','Dhaka',23.84,90.40,'international'),
    ('KTM','Kathmandu',27.70,85.36,'international'),
    ('HKG','Hong Kong',22.31,113.92,'international'),
    ('HAN','Hanoi',21.22,105.81,'international'),
    ('SGN','Ho Chi Minh City',10.82,106.65,'international'),
    ('CGK','Jakarta',-6.13,106.66,'international'),
    ('DPS','Bali',-8.75,115.17,'international'),
    ('MNL','Manila',14.51,121.02,'international'),
    ('TPE','Taipei',25.08,121.23,'international'),
    ('ICN','Seoul',37.46,126.44,'international'),
    ('NRT','Tokyo',35.77,140.39,'international'),
    ('KIX','Osaka',34.43,135.24,'international'),
    ('PEK','Beijing',40.08,116.59,'international'),
    ('PVG','Shanghai',31.14,121.81,'international'),
    ('CAN','Guangzhou',23.39,113.30,'international'),
    ('SYD','Sydney',-33.94,151.17,'international'),
    ('MEL','Melbourne',-37.67,144.84,'international'),
    ('BNE','Brisbane',-27.38,153.12,'international'),
    ('PER','Perth',-31.94,115.97,'international'),
    ('AKL','Auckland',-37.01,174.79,'international'),
    ('JFK','New York',40.64,-73.78,'international'),
    ('EWR','Newark',40.69,-74.17,'international'),
    ('ORD','Chicago',41.98,-87.90,'international'),
    ('LAX','Los Angeles',33.94,-118.41,'international'),
    ('SFO','San Francisco',37.62,-122.38,'international'),
    ('SEA','Seattle',47.45,-122.31,'international'),
    ('DFW','Dallas',32.90,-97.04,'international'),
    ('MIA','Miami',25.79,-80.29,'international'),
    ('YYZ','Toronto',43.68,-79.63,'international'),
    ('YVR','Vancouver',49.19,-123.18,'international'),
    ('MEX','Mexico City',19.44,-99.07,'international'),
    ('GRU','Sao Paulo',-23.43,-46.47,'international'),
    ('EZE','Buenos Aires',-34.82,-58.54,'international'),
    ('SCL','Santiago',-33.39,-70.79,'international'),
    ('LIM','Lima',-12.02,-77.11,'international'),
]
AIRPORTS = {c: {'code':c,'city':city,'lat':lat,'lon':lon,'kind':kind} for c,city,lat,lon,kind in AIRPORT_ROWS}

SCENARIOS = {
 'clear': {'id':'clear','label':'Clear skies','description':'Normal, low-congestion simulated network.', 'weather':'FAIR', 'factor':0.02,'disabled':[],'separation':5,'runway_closed':[]},
 'monsoon': {'id':'monsoon','label':'Monsoon pulse','description':'Heavy coastal weather increases travel cost near Chennai, Kochi and Colombo.', 'weather':'MONSOON','factor':0.09,'disabled':[], 'separation':5, 'runway_closed':[]},
 'storm': {'id':'storm','label':'Storm diversion','description':'Eastern corridor closure and storm-cost increase; alternate routes become attractive.', 'weather':'STORM','factor':0.18,'disabled':['MAA-VTZ','BBI-CCU','HYD-VTZ'], 'separation':10,'runway_closed':['RWY 27']},
 'groundstop': {'id':'groundstop','label':'Ground stop','description':'Single open runway and severe separation constraints stress the CSP.', 'weather':'GROUND STOP','factor':0.25,'disabled':[], 'separation':10,'runway_closed':['RWY 27','RWY 18']},
 'peak': {'id':'peak','label':'Peak traffic','description':'High demand and congestion around major hubs; available runway time is tighter.', 'weather':'BUSY','factor':0.19,'disabled':[], 'separation':10,'runway_closed':[]},
}

MAX_KM_PER_MIN = 850/60

def haversine(a:dict,b:dict)->float:
    rlat1,rlon1,rlat2,rlon2=map(radians,(a['lat'],a['lon'],b['lat'],b['lon']))
    dlat=rlat2-rlat1; dlon=rlon2-rlon1
    x=sin(dlat/2)**2+cos(rlat1)*cos(rlat2)*sin(dlon/2)**2
    return 6371*2*atan2(sqrt(x),sqrt(max(0,1-x)))


def corridor_id(a:str,b:str)->str:
    return '-'.join(sorted((a,b)))

def build_corridors()->list[dict]:
    """Stable connected simulated graph: 5 nearest neighbours plus selected long flights."""
    codes=list(AIRPORTS)
    pairs=set()
    for code in codes:
        ranked=sorted((haversine(AIRPORTS[code], AIRPORTS[other]),other) for other in codes if other!=code)
        for _,other in ranked[:5]: pairs.add(tuple(sorted((code,other))))
    for a,b in [
      ('MAA','DEL'),('MAA','BOM'),('MAA','CCU'),('MAA','SIN'),('MAA','CMB'),
      ('BLR','DEL'),('BLR','SIN'),('BLR','BOM'),('HYD','DEL'),('HYD','BOM'),
      ('BOM','DXB'),('BOM','DOH'),('DEL','DXB'),('DEL','BKK'),('CCU','BKK'),
      ('SIN','KUL'),('SIN','BKK'),('COK','DXB'),('CMB','KUL'),('BOM','CCU'),
      ('DEL','CCU'),('DEL','GAU'),('BLR','COK'),('CCU','MAA'),('HYD','VTZ'),
      ('MAA','VTZ'),('CCU','BBI'),
      ('DXB','LHR'),('DXB','FRA'),('DXB','CAI'),('SIN','SYD'),('SIN','HKG'),
      ('DEL','LHR'),('DEL','IST'),('MAA','LHR'),('BOM','LHR'),('DOH','JFK'),
      ('FRA','JFK'),('LHR','JFK'),('CDG','JFK'),('LHR','LAX'),('SFO','NRT'),
      ('LAX','SYD'),('HKG','NRT'),('IST','LHR'),('JNB','LHR'),('CMN','MAD'),
      ('KUL','PER'),('MNL','SYD'),('GRU','MIA'),('MIA','JFK'),('YYZ','LHR')]: pairs.add(tuple(sorted((a,b))))
    result=[]
    for a,b in sorted(pairs):
        distance=haversine(AIRPORTS[a],AIRPORTS[b])
        # Stable tiny cost variation, nonnegative and >= great-circle travel time.
        congestion=((sum(map(ord,a+b))*17)%17)/100
        result.append({'id':corridor_id(a,b),'a':a,'b':b,'km':round(distance,1),'congestion':congestion})
    return result

CORRIDORS=build_corridors()

def corridor_cost(c:dict,scenario:str)->float:
    sc=SCENARIOS[scenario]
    a,b=c['a'],c['b']
    local=0.0
    if scenario=='monsoon' and ({a,b}&{'MAA','COK','CMB','TRV','IXM','CJB'}): local+=0.50
    if scenario=='storm' and ({a,b}&{'MAA','HYD','VTZ','CCU','BBI','GAU'}): local+=0.32
    if scenario=='peak' and ({a,b}&{'DEL','BOM','BLR','MAA','HYD'}): local+=0.18
    return round(c['km']/MAX_KM_PER_MIN*(1+c['congestion']+sc['factor']+local),2)

def make_network(scenario:str='clear',extra_closed=())->dict:
    if scenario not in SCENARIOS: raise ValueError('Unknown weather scenario')
    valid_ids={c['id'] for c in CORRIDORS}
    if len(extra_closed)>8: raise ValueError('At most eight user-selected corridors can be closed')
    if set(extra_closed)-valid_ids: raise ValueError('Unknown corridor id in closure request')
    disabled=set(SCENARIOS[scenario]['disabled'])|set(extra_closed)
    return {'airports':list(AIRPORTS.values()),'corridors':[
        {**c,'cost':corridor_cost(c,scenario),'blocked':c['id'] in disabled} for c in CORRIDORS
    ],'scenario':SCENARIOS[scenario]}

RUNWAYS=[{'id':'RWY 09','label':'09 / East','heavy':True},
         {'id':'RWY 27','label':'27 / West','heavy':True},
         {'id':'RWY 18','label':'18 / South','heavy':False}]

AIRLINES=['IndiGo','Air India','Akasa','Vistara','SpiceJet','Singapore Airlines']
CALLSIGNS=['6E','AI','QP','UK','SG','SQ']
ORIGINS=['DEL','BOM','BLR','HYD','CCU','COK','SIN','DXB','CMB','GOI','PNQ','TRV']

def make_flights(count:int=14,seed:int=42)->list[dict]:
    rng=random.Random(seed)
    rows=[]
    for i in range(count):
        # Deliberately clustered to create interesting finite-domain conflicts.
        preferred=15 + (i//3)*10 + rng.choice([0,5,10])
        category='HEAVY' if i%6==0 else 'MEDIUM' if i%4 else 'LIGHT'
        direction='ARR' if i%2==0 else 'DEP'
        earliest=max(0,preferred-15)
        latest=min(140,preferred+35)
        rows.append({
            'id':f'FL-{i+1:02d}',
            'callsign':f'{CALLSIGNS[i%len(CALLSIGNS)]}{rng.randint(120,987)}',
            'airline':AIRLINES[i%len(AIRLINES)],
            'origin':ORIGINS[(i*7+seed)%len(ORIGINS)],
            'type':direction,
            'weight':category,
            'priority':3 if i%7==0 else 2 if i%4==0 else 1,
            'preferred':preferred,'earliest':earliest,'latest':latest,
        })
    return rows

def minutes_to_clock(n:int)->str:
    total=6*60+n
    return f'{total//60:02d}:{total%60:02d}'
