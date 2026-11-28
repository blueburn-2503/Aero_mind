"""AeroMind Studio — self-contained FastAPI backend + WebGL browser client."""
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from typing import Literal
from .data import AIRPORTS, CORRIDORS, SCENARIOS, RUNWAYS, make_flights, make_network
from .search import compare
from .itinerary import compare_itinerary
from .scheduling import solve_schedule
from .mission import plan_mission
from .operations import operations_scenario, taxi_search, build_graph, LEVELS, GATES, ops_flight_inspect
from . import experiments

ROOT=Path(__file__).resolve().parent
app=FastAPI(title='AeroMind Airfield Operations V8',version='8.0.0',description='Educational aviation operations optimizer — not for real flight operations')
app.mount('/static',StaticFiles(directory=ROOT/'static'),name='static')

class RouteRequest(BaseModel):
    start:str='MAA'
    goal:str='DXB'
    scenario:str='clear'
    closed_corridors:list[str]=Field(default_factory=list,max_length=8)
    via:list[str]=Field(default_factory=list,max_length=3)

class ScheduleRequest(BaseModel):
    scenario:str='clear'
    count:int=Field(default=14,ge=4,le=24)
    seed:int=Field(default=42,ge=0,le=100000)
    iterations:int=Field(default=1600,ge=100,le=5000)

class MissionRequest(BaseModel):
    origin:str='BOM'
    scenario:str='clear'
    traffic:int=Field(default=10,ge=4,le=20)
    seed:int=Field(default=42,ge=0,le=100000)
    arrival_minute:int=Field(default=65,ge=20,le=115)
    iterations:int=Field(default=1000,ge=100,le=5000)

@app.get('/')
def index():return FileResponse(ROOT/'static'/'ops.html')


@app.get('/api/report')
def report():return FileResponse(ROOT.parent/'docs'/'PROJECT_REPORT.md', filename='AeroMind_Project_Report.md',media_type='text/markdown')

@app.get('/api/health')
def health():return {'status':'ready','engine':'Python','version':'8.0.0'}

@app.get('/api/bootstrap')
def bootstrap():
    return {'network':make_network('clear'),'scenarios':list(SCENARIOS.values()),'runways':RUNWAYS,
            'flights':make_flights(),'about':{'name':'AeroMind Studio','disclaimer':'All flight data and operating constraints are simulated for educational use.'}}

@app.post('/api/routes/compare')
def routes(body:RouteRequest):
    try:return compare_itinerary(body.start.upper(),body.goal.upper(),body.scenario,body.via,body.closed_corridors)
    except ValueError as ex:raise HTTPException(status_code=422,detail=str(ex))

@app.post('/api/schedule/solve')
def schedules(body:ScheduleRequest):
    try:return solve_schedule(body.scenario,body.count,body.seed,body.iterations)
    except ValueError as ex:raise HTTPException(status_code=422,detail=str(ex))

@app.post('/api/mission/plan')
def mission(body:MissionRequest):
    try:
        return plan_mission(body.origin.upper(),body.scenario,body.traffic,
                            body.seed,body.arrival_minute,body.iterations)
    except ValueError as ex:
        raise HTTPException(status_code=422,detail=str(ex))

@app.get('/api/benchmarks')
def benchmarks():
    # Run actual algorithms. Fixed seeds make comparisons reproducible.
    cases=[('MAA','DEL'),('TRV','GAU'),('CMB','DXB'),('BLR','BKK')]
    rows=[]
    for scenario in ('clear','monsoon','storm'):
        for start,goal in cases:
            result=compare(start,goal,scenario)
            for method,r in result['results'].items():
                rows.append({'scenario':scenario,'start':start,'goal':goal,'algorithm':method,
                             'cost':r['cost'],'expanded':r['expanded'],'time_ms':r['time_ms']})
    schedule_cases=[]
    for count in (8,12,16):
        result=solve_schedule('clear',count,42,500)
        schedule_cases.append({'count':count,'solved':result['csp']['solved'],
                               'csp_ms':result['csp']['time_ms'],
                               'explored':result['csp']['explored'],
                               'initial_cost':result['csp']['objective'],
                               'optimized_cost':result['annealing']['objective'] if result['annealing'] else None,
                               'anneal_ms':result['annealing']['time_ms'] if result['annealing'] else None})
    return {'routes':rows,'schedules':schedule_cases,'note':'Timing reflects this server and is not hardware-independent. All values were computed live.'}


class OperationsRequest(BaseModel):
    level:str='busy'
    seed:int=Field(default=42,ge=0,le=100000)
    runway_closed:str|None=None
    iterations:int=Field(default=220,ge=0,le=2000)

@app.get('/api/operations/levels')
def operation_levels():return LEVELS

@app.post('/api/operations/generate')
def operations(body:OperationsRequest):
    try:return operations_scenario(body.level,body.seed,body.runway_closed,iterations=body.iterations)
    except ValueError as e:raise HTTPException(status_code=422,detail=str(e))

class TaxiRouteRequest(BaseModel):
    level:str='busy'
    start:str='EXIT_09L'
    goal:str='G01'

@app.post('/api/operations/taxi-compare')
def operations_taxi_compare(body:TaxiRouteRequest):
    if body.level not in LEVELS:raise HTTPException(status_code=422,detail='Invalid difficulty')
    graph=build_graph(LEVELS[body.level]['gates'])
    try:return {'graph':graph,'results':{a:taxi_search(graph,body.start,body.goal,a) for a in ('ucs','astar','greedy')}}
    except ValueError as e:raise HTTPException(status_code=422,detail=str(e))


# Experiment Lab: a new Python execution occurs only when RUN is pressed.
# The SQLite database keeps results across refreshes and restarts.
class ExperimentRequest(BaseModel):
    domain:Literal['route','taxi','schedule']='taxi'
    algorithm:Literal['ucs','astar','greedy','csp','anneal']='astar'
    level:str='busy'
    seed:int=Field(default=42,ge=0,le=100000)
    runway_closed:str|None=None
    start:str='EXIT_09L'
    goal:str='G01'
    weather:str='clear'
    closed_corridors:list[str]=Field(default_factory=list,max_length=8)
    via:list[str]=Field(default_factory=list,max_length=3)
    challenge:bool=False
    iterations:int=Field(default=350,ge=30,le=2000)

@app.post('/api/experiments/context')
def experiment_context(body:ExperimentRequest):
    try:
        context,key=experiments.context_for(body.model_dump())
        return {'scenario_key':key, 'context':context, 'runs':experiments.list_runs(key)}
    except ValueError as e:raise HTTPException(status_code=422,detail=str(e))

@app.post('/api/experiments/run')
def experiment_run(body:ExperimentRequest):
    try:return experiments.run_experiment(body.model_dump())
    except ValueError as e:raise HTTPException(status_code=422,detail=str(e))

@app.get('/api/experiments')
def experiment_history(scenario_key:str|None=None,limit:int=50):
    return {'runs':experiments.list_runs(scenario_key,max(1,min(250,limit)))}

@app.get('/api/experiments/export')
def experiment_export(scenario_key:str|None=None):
    runs=experiments.list_runs(scenario_key,250)
    return {'exported_at':__import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat(),
            'runs':[experiments.get_run(run['id']) for run in runs],
            'disclaimer':'Educational simulations. Python timings depend on the computer and workload.'}

@app.get('/api/experiments/{run_id}')
def experiment_detail(run_id:str):
    run=experiments.get_run(run_id)
    if not run:raise HTTPException(status_code=404,detail='Saved run not found')
    return run

@app.delete('/api/experiments/{run_id}')
def experiment_delete(run_id:str):
    if not experiments.delete_run(run_id):raise HTTPException(status_code=404,detail='Saved run not found')
    return {'deleted':run_id}
