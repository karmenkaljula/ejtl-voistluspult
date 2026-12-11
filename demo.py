"""Eraldi proovivõistlus; päris võistluse faili ei avata."""
import meet

def create():
    s=meet.fresh()
    def step(op,**kw):meet.apply(s,dict(kw,op=op))
    step("setup",title="EJTL-i proovivõistlus",date="",weigh="09.00–10.30",mode="Classic",
         ages=["Junior","Open"],absolute=["Junior","Open"],multi=True,ipf=True)
    for first,last,club in [("Laura","Kask","Klubi A"),("Emma","Saar","Klubi B"),("Liisa","Tamm","Klubi A"),("Anna","Lepp","Klubi C")]:
        step("person",first=first,last=last,club=club,sex="N",ages=["Junior","Open"],cat="−69")
    step("draw")
    for i,p in enumerate(s["people"]):
        step("weigh",id=p["id"],bw=66+i*.5,guest=False,openers=[120+2.5*i,75+2.5*i,150+5*i],rack=[12+i,8+i,4])
    step("session",name="Hommik",groups=["A","B"])
    for i,p in enumerate(s["people"]):step("assign",ids=[p["id"]],session="Hommik",group="A" if i<2 else "B")
    step("phase",session="Hommik")
    step("call",key="1.0.1")
    return s
