"""Editable far-side orchard. Called with the studio builder's mesh/material helpers."""
def build_orchard(mesh, mat, on_ray, rng, vector):
    from math import sin,cos,pi
    # The far edge crosses behind the top-left blossoms and right-hand leaves.
    back=on_ray(400,47,0).y
    moss=mat("Beyond the table, shaded garden", (48,53,28), .95)
    mesh("Garden ground",[(-18,back,-1.28),(18,back,-1.28),(18,18,-1.28),(-18,18,-1.28)],[(0,1,2,3)],moss)
    colors=[(44,57,25),(59,65,26),(72,81,33),(82,84,35),(98,108,40),(122,126,50),(137,131,52),(115,115,46)]
    mats=[mat("Orchard foliage "+str(i),c,.84) for i,c in enumerate(colors)]
    parts=[([],[]) for c in colors]
    for i in range(220):
        bx=rng.uniform(-10,12);by=back+rng.uniform(.2,6);bz=rng.uniform(-1.2,.3)
        for j in range(22):
            x=bx+rng.gauss(0,.29);y=by+rng.gauss(0,.29);z=bz+rng.gauss(0,.18)
            length=rng.uniform(.13,.37);width=length*rng.uniform(.26,.45);angle=rng.random()*pi*2
            a=vector((cos(angle)*length,sin(angle)*length,rng.uniform(-.13,.19)))
            b=vector((-sin(angle)*width,cos(angle)*width,rng.uniform(-.04,.07)));p=vector((x,y,z));vs,fs=parts[rng.randrange(8)]
            n=len(vs);vs.extend([p-a,p-a*.41+b,p+a*.34+b*.83,p+a,p+a*.34-b*.83,p-a*.41-b,p+vector((0,0,.03))])
            fs.extend((n+k,n+(k+1)%6,n+6) for k in range(6))
    for i,(verts,faces) in enumerate(parts):mesh("Orchard leaf clusters",verts,faces,mats[i],True)

