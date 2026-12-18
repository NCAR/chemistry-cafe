Chemistry Cafe API
==============

API for the Chemistry Cafe web application found here https://github.com/NCAR/chemistrycafe


# Getting Started

## Google Cloud

In order to use Google Authentication, a Google Cloud OAuth 2.0 project must be used for testing. When creating the project, `http://localhost:8080/signin-google` should be added to the list of Authorized redirect URIs.

## Environment Variables

For the backend to connect to the PostgreSQL server, certain environment variables must be specified. The default values can be seen in `docker-compose.yml`. These variables are the following:

```py
# Required
GOOGLE_CLIENT_ID=<client_id>
GOOGLE_CLIENT_SECRET=<client_secret>
POSTGRES_USER=chemistrycafedev
POSTGRES_PASSWORD=chemistrycafe
POSTGRES_DB=chemistry_db

# Optional with defaults
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
FRONTEND_HOST=http://localhost:5173
BACKEND_BASE_URL=/
SEED_DATABASE=        # true or false; empty seeds only in Development
```

`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` can be found in a google cloud project. These variables may be set in a `.env` file in the `/backend/ChemistryCafeAPI` directory or created on the machine itself.

`FRONTEND_HOST` specifies where the frontend is located and `BACKEND_BASE_URL` specifies what prefix the backend is on for its current host.  

## Command line

Install the `dotnet` tool

### macOS

```
brew install dotnet
```

### Windows

Windows has many ways of installing dotnet. The easiest way of doing so is to use the installer because it isn't bound to any specific IDE. More details about how to install dotnet on Windows can be found [here](https://learn.microsoft.com/en-us/dotnet/core/install/windows).

---

Then build the project

```
dotnet run
```

This should start a server. You should be able to access a swagger page on the port that the server stars, for example [http://localhost:8080/swagger](http://localhost:8080)

# Database
The API uses PostgreSQL. The backend applies the EF migrations in `ChemistryCafeAPI/Migrations` when it starts, so an empty database gets all the tables.

# Using the MICM API

When ran in development mode the API launches a Swagger page with all the routes and the various inputes and outputs.

Most routes take in JSON as outputs and give responses as JSON.

# File Structure
This API was written using Controller, Service, Model methodology. The controllers route the incoming traffic and replies using the functions within services which actually do the logic. The models are the various entities in the database.

# License

- [Apache 2.0](/LICENSE)

Copyright (C) 2018-2024 National Center for Atmospheric Research
