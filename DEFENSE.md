# Defence notes

Below are my defense notes:

## What it does

CampusLab is a university laboratory booking system developed so students can see laboratories and workstations, check availability, book workstations and cancel their own bookings. Laboratory staff can manage their laboratories, add workstations and view bookings on their own laboratories.

The application also includes an AI assistant that helps the student choose a time to book their lab date.

## The three files I will open


1. `services/staffService.js`, because it contains simple permission checks. It checks whether a user is staff before allowing them to add laboratories or workstations. It also checks whether they are assigned to a particular laboratory.
2. `routes/bookingRoutes.js`, because it shows how the HTTP API receives requests and calls the service layer.
3. `services/suggestionService`, because it contains the AI suggestion logic, validates the model's answer and checks actual workstation availability.

## Decisions I can defend


- Stack: I chose Node.js and Express for the backend because they allow me to build the server and REST API using JavaScript.
For the frontend I used HTML, CSS and JavaScript instead of a large frontend framework because the course asked for plain HTML.
I did choose something differently and it was sqlite but I found out that the data will wipe every restart with render so I moved to postgres on neon per the lab instructions, what could change my mind is that If the frontend became much more complex, I would consider React
- Where the rules live: the application is split into three main layers: Routes receive HTTP requests, services contain the application's rules, repositories communicate with the database. For example, when a student books a workstation, the booking route receives the request, the booking service checks whether it is valid, and the repository saves it in PostgreSQL. I rejected Putting all the logic directly inside route handlers because that would make the code harder to maintain. What would change my mind is If the application became significantly larger, I might introduce additional layers or separate services.
- Authentication and authorization:CampusLab supports two ways to sign in which are Email and password And Google OAuth.
Passwords are hashed using bcrypt instead of being stored as plain text.
After successful authentication, Express sessions keep the user signed in.
Authentication tells the application who the user is. Authorization decides what that user is allowed to do, I Rejected: Storing passwords as plain text or relying only on frontend permission checks.
What could change my mind is if the project was a big project for a real business I would consider a more advanced identity and access-management system.
- The model, and why that one:I chose Google Gemini because the main problem is understanding natural language.
A student might write "I'm free this weekend afternoon". A normal form would require the student to select every date and time manually. Gemini interprets the message and returns possible time windows. The application then checks the actual database to find free workstations. I rejected a normal keyword-only system as the main solution because it cannot understand more complicated requests as well. What would change my mind: is changing gemini model because it timeouts quite a bit while testing
- What the MCP server exposes, and what it deliberately does not: The MCP server exposes two original lecture tools and five CampusLab booking tools:
list_workstations, check_availability, list_my_bookings,  book_workstation, cancel_my_booking,  It acts as one ordinary student account, not an administrator. The MCP tools call the same service functions as the HTTP routes. This is important because they must follow the same booking and ownership rules. It deliberately does not expose staff management tools.I rejected: Giving the MCP server direct database access because that could bypass the application's permission rules.
- The database shape: The application uses PostgreSQL. Its main tables are:  users – stores user accounts. labs – stores laboratories. workstations – stores workstations belonging to laboratories. bookings – stores reservations. lab_staff – connects staff members to laboratories. The lab_staff table represents a many-to-many relationship: one staff member can manage multiple laboratories, and one laboratory can have multiple staff members. The database schema is changed through numbered SQL migrations. Each migration is recorded so it is not applied again unnecessarily, I rejected: SQLite because PostgreSQL is more suitable for a deployed application with multiple users. I could change my mind back to SQLite if I wasn't using render

## How I know it works
The acceptance criteria in  SPEC.md use IDs such as AC-1 and AC-24. The test names include these IDs so that each requirement can be traced to its test. I run the tests using: npm test,  I check coverage using: npm run coverage The coverage requirements are 100% for the service layer and at least 80% overall. Coverage tells me which parts of the code were executed during tests. It does not automatically prove that every possible situation is correct, so the actual assertions in the tests are important too. I also checked the application manually in the browser, including the booking flow, different user roles, responsive layouts and the AI suggestion interface. Other stuff I have also done is CI runs on every push , and Live checks with real results such as checking if other users can cancel your bookings , or users being able to see your E-mail on bookings.

## What is wrong with it

1 Demo accounts: seeded demo accounts use a known password and should not remain enabled in a real production system. Session storage: the default Express MemoryStore is not suitable for a production application with multiple instances or restarts. 2 A persistent session store would be better. 3 AI fallback: the keyword fallback understands common expressions but cannot interpret every possible way a person describes their availability.

## The thing in this repository I did not write and cannot explain

Advisory lock – data/migrate.js The migration system uses a PostgreSQL advisory lock to prevent multiple application instances from running database migrations at the same time. I understand that it prevents two processes from modifying the database schema simultaneously, but I still need to understand how PostgreSQL creates, holds and releases this lock.