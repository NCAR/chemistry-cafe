#!/bin/sh

docker compose up mysql -d
dotnet test backend-tests/ChemistryCafeAPI.Tests --collect:"Code Coverage;Format=cobertura"
docker compose down
