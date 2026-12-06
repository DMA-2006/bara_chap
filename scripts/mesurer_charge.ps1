# Mesure la tenue en charge de la démonstration Docker, dans des conditions identiques.
#
# Chaque essai repart de la MÊME base : sans cela, les demandes créées par un essai
# alourdiraient le suivant et les résultats ne seraient plus comparables.
#
#   .\scripts\mesurer_charge.ps1 -CreerInstantane            (une fois : base neuve + simulation)
#   .\scripts\mesurer_charge.ps1 -Processus 2 -Utilisateurs 50
#
# Le résultat tient en une ligne : requêtes, débit, erreurs, durée des réponses.

param(
    [switch]$CreerInstantane,
    [int]$Processus = 2,
    [int]$Utilisateurs = 50,
    [int]$Secondes = 60,
    [int]$Montee = 20
)

$ErrorActionPreference = "Continue"
Set-Location (Split-Path $PSScriptRoot -Parent)
$compose = @("compose", "-f", "compose.demo.yaml", "--env-file", ".env.demo")

function Demo { docker @compose @args 2>&1 | Out-Null }
function Attendre-Api {
    for ($i = 0; $i -lt 60; $i++) {
        if ((docker @compose ps api --format "{{.Health}}") -eq "healthy") { return }
        Start-Sleep -Seconds 2
    }
    throw "L'API ne devient pas saine."
}

if ($CreerInstantane) {
    Demo down -v
    Demo up -d api taches
    Attendre-Api
    docker @compose --profile outils run --rm simulation
    Demo exec -T db pg_dump -U barachap --format=custom --file=/tmp/instantane.dump barachap
    Write-Host "Instantane cree."
    return
}

# Même base à chaque essai.
Demo stop api taches
Demo exec -T db psql -U barachap -d postgres -c "DROP DATABASE barachap WITH (FORCE)"
Demo exec -T db psql -U barachap -d postgres -c "CREATE DATABASE barachap OWNER barachap"
Demo exec -T db pg_restore -U barachap --no-owner --dbname=barachap /tmp/instantane.dump
$env:WEB_CONCURRENCY = "$Processus"
Demo up -d api taches
Attendre-Api

# Une machine chargee fausse tout : cet etalon permet de s'en apercevoir. Une boucle de 3
# millions d'additions prend de l'ordre d'une demi-seconde sur une machine au repos ; si
# elle prend plusieurs secondes, les temps de reponse ci-dessous ne valent rien.
$etalon = docker @compose exec -T api python -c "import time;t=time.perf_counter();sum(i*i for i in range(3_000_000));print(round(time.perf_counter()-t,2))"
Write-Host "Etalon de vitesse du processeur : $etalon s"
Write-Host "== $Processus processus, $Utilisateurs utilisateurs, $Secondes s =="
docker @compose --profile charge run --rm charge --headless --users $Utilisateurs `
    --spawn-rate $Montee --run-time "${Secondes}s" --only-summary 2>&1 |
    Select-String -Pattern "RÉUSSI|ÉCHEC|Aggregated|HTTPError" |
    ForEach-Object { ($_.Line -replace "\s+", " ").Trim() }

